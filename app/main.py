import os
import re
import json
import logging
from typing import List, Optional
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from openai import OpenAI
import anthropic

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Parallel Reader AI")

# Mount static files and templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

class ProviderConfig(BaseModel):
    provider: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None

class TranslationRequest(BaseModel):
    text: str
    source_lang: str = "Auto-detect"
    target_lang: str = "English"
    temperature: float = 0.3
    model: str = "qwen/qwen3.5-9b"
    config: ProviderConfig

class AlignmentRequest(BaseModel):
    source_full: str
    target_full: str
    selection: str
    source_lang: str = "Auto-detect"
    target_lang: str = "English"
    temperature: float = 0.1
    model: str = "qwen/qwen3.5-9b"
    config: ProviderConfig

def get_client(config: ProviderConfig):
    if config.provider == "anthropic":
        return anthropic.Anthropic(api_key=config.api_key)
    
    # OpenAI compatible providers
    base_url = config.base_url
    if config.provider == "lmstudio":
        base_url = base_url or "http://127.0.0.1:1234/v1"
    elif config.provider == "ollama":
        base_url = base_url or "http://127.0.0.1:11434/v1"
    elif config.provider == "openai":
        base_url = base_url or "https://api.openai.com/v1"
    elif config.provider == "abacus":
        base_url = base_url or "https://routellm.abacus.ai/v1"
        
    return OpenAI(base_url=base_url, api_key=config.api_key or "not-needed")

@app.post("/models")
async def get_models(config: ProviderConfig):
    try:
        if config.provider == "anthropic":
            # Anthropic doesn't have a simple models.list() like OpenAI in the same way
            # but we can return some common ones or try to fetch if they added it
            return {"models": ["claude-3-5-sonnet-20240620", "claude-3-opus-20240229", "claude-3-haiku-20240307"]}
            
        client = get_client(config)
        response = client.models.list()
        return {"models": [m.id for m in response.data]}
    except Exception as e:
        logger.error(f"Error fetching models for {config.provider}: {e}")
        # Return sensible defaults for each provider
        defaults = {
            "lmstudio": ["local-model"],
            "ollama": ["llama3", "mistral", "qwen2.5"],
            "openai": ["gpt-4o", "gpt-4o-mini", "gpt-3.5-turbo"],
            "anthropic": ["claude-3-5-sonnet-20240620"],
            "abacus": ["route-llm"]
        }
        return {"models": defaults.get(config.provider, ["default-model"])}

@app.get("/", response_class=HTMLResponse)
async def read_root(request: Request):
    return templates.TemplateResponse(request=request, name="index.html")

@app.post("/translate")
async def translate_text(request: TranslationRequest):
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="No text provided")

    try:
        source_info = f"from {request.source_lang}" if request.source_lang != "Auto-detect" else ""
        system_prompt = "You are a professional, context-aware translator. You translate the entire text while maintaining paragraph breaks."
        user_prompt = (
            f"Translate the following text {source_info} into {request.target_lang}. "
            "CRITICAL: Preserve the exact paragraph structure. Every newline in the original must have a corresponding newline in the translation. "
            "Return ONLY the translated text, nothing else.\n\n"
            f"Text:\n{request.text}"
        )

        client = get_client(request.config)
        
        usage = {"prompt_tokens": 0, "completion_tokens": 0}
        
        if request.config.provider == "anthropic":
            response = client.messages.create(
                model=request.model,
                max_tokens=4000,
                temperature=request.temperature,
                system=system_prompt,
                messages=[{"role": "user", "content": user_prompt}]
            )
            translated_full = response.content[0].text.strip()
            usage = {
                "prompt_tokens": response.usage.input_tokens,
                "completion_tokens": response.usage.output_tokens
            }
        else:
            response = client.chat.completions.create(
                model=request.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=request.temperature
            )
            translated_full = response.choices[0].message.content.strip()
            # Robust usage extraction
            if hasattr(response, "usage") and response.usage:
                usage = {
                    "prompt_tokens": getattr(response.usage, "prompt_tokens", 0),
                    "completion_tokens": getattr(response.usage, "completion_tokens", 0)
                }
            elif isinstance(response, dict) and "usage" in response:
                usage = {
                    "prompt_tokens": response["usage"].get("prompt_tokens", 0),
                    "completion_tokens": response["usage"].get("completion_tokens", 0)
                }
            
            # Fallback estimation if still 0
            if usage["prompt_tokens"] == 0:
                usage["prompt_tokens"] = len(user_prompt) // 4
            if usage["completion_tokens"] == 0:
                usage["completion_tokens"] = len(translated_full if 'translated_full' in locals() else content) // 4
        
        # Split both by newlines to create segments
        orig_paras = [p.strip() for p in request.text.split("\n") if p.strip()]
        trans_paras = [p.strip() for p in translated_full.split("\n") if p.strip()]
        
        # Align them
        result = []
        max_len = max(len(orig_paras), len(trans_paras))
        for i in range(max_len):
            orig = orig_paras[i] if i < len(orig_paras) else ""
            trans = trans_paras[i] if i < len(trans_paras) else ""
            result.append({"original": orig, "translation": trans})
            
        return {"segments": result, "usage": usage}

    except Exception as e:
        logger.error(f"Translation error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/align")
async def align_phrase(request: AlignmentRequest):
    try:
        source_lang = request.source_lang if request.source_lang != "Auto-detect" else "source"
        system_prompt = "You are a mechanical text processor. Your ONLY output is the Translation text with <mark> tags. Do not think. Do not explain."
        user_prompt = (
            f"Original ({source_lang}): {request.source_full}\n"
            f"Translation ({request.target_lang}): {request.target_full}\n"
            f"Phrase to find: {request.selection}\n\n"
            "TASK: Find the translation of the phrase and wrap it in <mark> tags within the Translation text.\n"
            "FORMAT: Return ONLY the final marked text. NO EXPLANATIONS. NO REASONING. NO INTRODUCTIONS."
        )

        client = get_client(request.config)
        usage = {"prompt_tokens": 0, "completion_tokens": 0}
        
        if request.config.provider == "anthropic":
            response = client.messages.create(
                model=request.model,
                max_tokens=500,
                temperature=0.0,
                system=system_prompt,
                messages=[{"role": "user", "content": user_prompt}]
            )
            content = response.content[0].text.strip()
            usage = {
                "prompt_tokens": response.usage.input_tokens,
                "completion_tokens": response.usage.output_tokens
            }
        else:
            response = client.chat.completions.create(
                model=request.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.0,
                max_tokens=500,
                stop=["<thought>", "Thinking Process", "Explanation:"]
            )
            content = response.choices[0].message.content.strip()
            # Robust usage extraction
            if hasattr(response, "usage") and response.usage:
                usage = {
                    "prompt_tokens": getattr(response.usage, "prompt_tokens", 0),
                    "completion_tokens": getattr(response.usage, "completion_tokens", 0)
                }
            elif isinstance(response, dict) and "usage" in response:
                usage = {
                    "prompt_tokens": response["usage"].get("prompt_tokens", 0),
                    "completion_tokens": response["usage"].get("completion_tokens", 0)
                }
            
            # Fallback estimation if still 0
            if usage["prompt_tokens"] == 0:
                usage["prompt_tokens"] = len(user_prompt) // 4
            if usage["completion_tokens"] == 0:
                usage["completion_tokens"] = len(translated_full if 'translated_full' in locals() else content) // 4
        
        # Strip common LLM artifacts
        if "```" in content:
            parts = content.split("```")
            content = parts[1].strip() if len(parts) > 1 else parts[0].strip()
            if content.startswith("html") or content.startswith("text"):
                content = content[4:].strip()

        return {"html": content, "usage": usage}

    except Exception as e:
        logger.error(f"Alignment error: {str(e)}")
        return {"html": request.target_full, "usage": {"prompt_tokens": 0, "completion_tokens": 0}}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
