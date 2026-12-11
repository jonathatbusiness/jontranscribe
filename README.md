# JonTranscribe

**Local audio and video transcription for Windows.** JonTranscribe runs transcription on your computer, with optional Vulkan GPU acceleration and multilingual translation.

[Leia em português (Brasil)](README.pt-BR.md)

For step-by-step instructions, see the [User Guide](docs/USER_GUIDE.md).

## Features

- Transcribe supported audio and video files locally with Whisper.cpp.
- Use Vulkan GPU acceleration on compatible hardware or process on the CPU.
- Choose among Tiny, Base, Small, Medium, Large v3, and Turbo Whisper.cpp models.
- Translate between supported languages with the M2M100 418M INT8 model. Translation processes transcription segments with contextual text.
- Automatically segment subtitle output using transcription timestamps.
- Export TXT, SRT, VTT, or JSON. TSV is available with the experimental Python Whisper engine.
- Download, verify, repair, remove, and choose storage for models from the model manager.
- Review completed jobs in history and configure processing languages, model, device, output folder, and formats.
- The interface defaults to English and also supports Português (Brasil), Español, and Français. Use the selector in the sidebar below AI Models; changes apply immediately and persist. The interface language is independent of processing languages.

## Offline processing

Transcription and translation run locally after the required models have been downloaded. Initial model downloads require an internet connection. The application does not send media to a transcription service.

## System requirements

- Windows 10 or later, 64-bit (x64). The published installer is Windows x64.
- CPU processing requires a supported x64 Windows environment.
- Vulkan acceleration requires a Vulkan-capable GPU and compatible driver. Availability is checked by the application; GPU detection alone does not guarantee that a particular job uses the GPU.
- Model storage and memory needs vary by model. Large v3 requires substantially more resources than Tiny or Base.

## Install

Download the Windows x64 installer from [JonTranscribe GitHub Releases](https://github.com/jonathatbusiness/jontranscribe/releases). Select a release asset named `JonTranscribe-<version>-Windows-x64-Setup.exe`. Start the app and download the Whisper model and, if needed, the M2M100 translation model in **Models**. Model files are not included in the installer.

The project also provides third-party source materials and checksums with packaged releases. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for component notices and applicable license texts.

## Development

Requirements: Node.js and npm, plus the project's prepared local third-party runtime files for packaging. No model download is required to work on the interface or application code.

```sh
npm ci
npm run dev
```

Build the application assets with `npm run build:app`. The Windows packaging command is `npm run package:win`; it runs the distribution checks and creates release artifacts. Read `RELEASE.md` before packaging. Do not run packaging without the prepared dependencies and required local resources.

## Limitations

- The published package target is Windows x64; this README does not claim that other operating systems are supported.
- GPU acceleration depends on Vulkan hardware, drivers, and the actual selected backend. CPU processing is available as an alternative.
- The experimental Python Whisper backend requires a separately configured Python environment and has additional dependencies; it is not included in the standard runtime.
- Transcription quality and speed vary with the model, language, recording, and hardware. Translation quality also varies by language and context.
- The bundled FFmpeg configuration supports media with audio tracks; this does not guarantee every codec, container, or file will work.

## Individual benchmark results

One test used an AMD Ryzen 5 5600X, AMD Radeon RX 6600 8 GB, and 24 GB RAM. The input was a 3 minute 41 second, 14.7 MB Portuguese recording translated to English, using GPU transcription, CPU M2M100 translation, and SRT export.

| Whisper model | Total time | Relative speed |
| --- | ---: | ---: |
| Small | 36 seconds | 6.15x |
| Turbo | 53 seconds | 4.18x |
| Large v3 | 63 seconds | 3.51x |

These are individual test results, not a performance guarantee. Results will differ with hardware, drivers, audio, settings, and software versions.

## Third-party licenses

JonTranscribe uses third-party components and models with their own licenses and notices. The distributed notice file is [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); release packages also provide the applicable license texts and third-party source materials. This project does not declare a license for JonTranscribe's own code.

## Business analysis behind it

Manual transcription is slow, repetitive work, and cloud transcription services are not always an option for sensitive recordings. JonTranscribe redesigns that workflow as a local process: audio and video are transcribed and translated on the user's own machine, in several languages, without sending the content to an external service.

The business analysis work behind the product includes:

- **Process improvement** — replacing manual listening-and-typing with an automated, repeatable transcription and translation workflow, including subtitle export.
- **Requirements analysis** — balancing accuracy, speed, hardware constraints and privacy: offline processing, selectable Whisper models and GPU or CPU backends are requirements-led choices, documented with their limitations above.
- **Internationalisation** — multilingual transcription, translation and interface languages (Portuguese, English, Spanish and French) designed for cross-border work.
- **Honest constraints** — supported platform, hardware dependencies and benchmark conditions are stated explicitly, so users can judge fitness for their own process.

## Author

Jonatha L Teixeira — Business Analyst working in digital transformation, organisational change management and process improvement.

- Portfolio: https://jonatha-teixeira-portfolio.vercel.app/
- LinkedIn: https://www.linkedin.com/in/jonatha-l-teixeira-jlt/
