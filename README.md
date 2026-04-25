# Parallel Reader AI

A sophisticated web application for language learners that provides parallel, context-aware translation with interactive phrase alignment. Designed to work with local LLMs (like LM Studio) to ensure privacy and low latency.

## 🌟 Key Features

- **Context-Aware Translation**: Unlike simple segment-by-segment translators, this app translates the entire text in one go. This ensures that gender, tense, and terminology remain consistent across the whole material.
- **Interactive Phrase Alignment**: Select any phrase in the original text, and the AI will find and highlight its translation in the corresponding paragraph.
- **Sticky Selection**: A robust, bidirectional selection engine. When you select text in either column (original or translation), it stays highlighted in orange. Works identically in both directions.
- **Learning Vocabulary Notes**: Every aligned phrase is automatically saved to a "Vocabulary List" at the bottom of the page.
- **Anchor Navigation**: Click on any vocabulary note to smoothly scroll back to the exact paragraph where the phrase was found. The paragraph will pulse to provide visual feedback.
- **Dynamic Theme Engine**: Support for both Dark and Light modes with persistent settings.
- **LM Studio Integration**: Built to work out-of-the-box with local OpenAI-compatible API servers.

## 🚀 Tech Stack

- **Backend**: FastAPI (Python 3.12+)
- **Frontend**: Vanilla JavaScript (ES6+), Modern CSS (CSS Variables)
- **AI Integration**: OpenAI SDK (configured for local base_url)
- **Styling**: Premium Dark/Light theme with Glassmorphism effects
- **Privacy**: No database required. All settings, history, and notes are stored locally in your browser.

## 🔒 Privacy & Security

This application is designed with a "Privacy First" approach:

- **Local AI**: Use local providers like LM Studio or Ollama to keep your data 100% on your machine.
- **External AI**: If you choose to use OpenAI, Anthropic, or Abacus, your text will be sent to those specific providers for processing.
- **Local Storage**: Your API keys, reading history, and vocabulary notes are saved exclusively in your browser's `localStorage`. No data is ever sent to *our* servers (there is none).

## 🛠️ Installation & Setup

1. **Clone the repository**:

   ```bash
   git clone https://github.com/Veloriba/parallel-reader-ai.git
   cd parallel-reader-ai
   ```

2. **Install dependencies**:

   ```bash
   uv sync
   ```

3. **Start your Local LLM Server**:
   - Open **LM Studio**.
   - Load a model (tested with `gemma-4-e4b` and `qwen3.5-9b`).
   - Start the Local Server at `http://127.0.0.1:1234`.

4. **Run the application**:

   ```bash
   uv run uvicorn app.main:app --reload
   ```

5. **Open in browser**:
   Navigate to `http://127.0.0.1:8000`.

### 💡 New to `uv`?

[**uv**](https://github.com/astral-sh/uv) is an extremely fast Python package manager. If you don't have it installed:

```bash
# macOS/Linux
curl -LsSf https://astral-sh.uv/install.sh | sh

# Windows
powershell -c "irm https://astral-sh.uv/install.ps1 | iex"
```

*Alternatively, you can use traditional pip, but `uv` is recommended for speed and reproducibility.*

## 📖 How to Use

1. **Paste** your text into the input area.
2. **Select** the target language and adjust the temperature.
3. **Click "Translate & Align"**.
4. **Read** side-by-side. If you see an interesting phrase, **select it with your mouse**.
5. The translation will be highlighted in the right column and saved to your **Vocabulary Notes**.
6. Review your notes later and **click them** to jump back to the original context.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 💖 Support the Project

- [**GitHub Sponsors**](https://github.com/sponsors/veloriba)
- [**Buy Me a Coffee**](https://www.buymeacoffee.com/veloriba)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
