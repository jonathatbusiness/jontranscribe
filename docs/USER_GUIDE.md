# JonTranscribe User Guide

[Read this guide in Brazilian Portuguese](USER_GUIDE.pt-BR.md)

## Contents

1. [About JonTranscribe](#1-about-jontranscribe)
2. [System requirements](#2-system-requirements)
3. [Installation](#3-installation)
4. [Managing AI models](#4-managing-ai-models)
5. [Transcribing](#5-transcribing)
6. [Translating](#6-translating)
7. [Export formats](#7-export-formats)
8. [History](#8-history)
9. [Settings](#9-settings)
10. [Choosing a transcription model](#10-choosing-a-transcription-model)
11. [Troubleshooting](#11-troubleshooting)
12. [Frequently asked questions](#12-frequently-asked-questions)
13. [Known limitations](#13-known-limitations)

## 1. About JonTranscribe

JonTranscribe transcribes supported audio and video files on your computer. You can choose a Whisper.cpp model and use CPU processing or Vulkan GPU acceleration when available. You can also translate a transcript with M2M100, export text and subtitle files, review completed jobs in **History**, and manage model storage and preferences.

Processing is local. After downloading the required models, transcription and translation do not need an internet connection. The application does not upload your media to a transcription server. An internet connection is needed to download the installer and models.

## 2. System requirements

1. Use **Windows 10 or later, 64-bit (x64)**. The published installer targets Windows x64.
2. Use a compatible x64 processor. CPU processing is supported; no dedicated GPU is required.
3. Provide enough RAM and free disk space for Windows, the application, the selected models, and your media. Model needs vary; Large v3 requires substantially more resources than Tiny or Base. The application does not define verified minimum RAM or disk figures.
4. For GPU acceleration, use a Vulkan-capable GPU with a compatible driver. Open **Settings** and select **Verify again** in **Hardware** to check device availability. A detected GPU is not a guarantee that every job will use it.
5. Keep additional free disk space for model downloads and exported files. Check **Available space** in **Model storage** before moving or downloading large models.

## 3. Installation

1. Open [JonTranscribe GitHub Releases](https://github.com/jonathatbusiness/jontranscribe/releases) and download the Windows x64 installer named `JonTranscribe-<version>-Windows-x64-Setup.exe`.
2. Run the downloaded installer and follow its prompts. Choose the installation folder if needed.
3. Launch **JonTranscribe** from the Start menu or desktop shortcut.
4. On first launch, wait for **Prepare your environment** to check FFmpeg and the transcription engines. FFmpeg and at least one transcription engine are required. Vulkan and Python Whisper are optional.
5. If a required component is unavailable, use **Install** or **Manual** where offered, then select **Verify again**. Python Whisper is an experimental option and is not required for the standard Whisper.cpp workflow.
6. Open **AI models** and download the transcription model you want. For translation, download the M2M100 model too. Model files are downloaded separately from the installer.

## 4. Managing AI models

1. Select **AI models** in the sidebar.
2. In **Transcription**, find the model you want and select **Download**. Wait for the transfer and integrity check to finish. A downloaded model must be verified before it is available.
3. Choose a model based on your needs: smaller models generally use fewer resources and process faster; larger models generally offer stronger recognition but need more memory and time. Results depend on the recording, language, and hardware.
4. Read each card's displayed size and its **Quality** and **Speed** indicators before downloading. **Small** is marked **Recommended** in the application.
5. If a model shows **Verification pending**, select **Verify integrity**. If it is reported as corrupted, select **Repair** when offered.
6. To manage model location, use **Model storage**. Select **Change folder**, choose a destination, then select **Transfer models** to move existing files or **Use without transferring** to use the new folder without moving them. Wait for the transfer or verification to finish. Use **Open folder** to view the current model folder.
7. To remove a user-downloaded transcription model, select **Delete** on its card and confirm. To remove the translation model, use **Delete** in **Translation**. A bundled or legacy transcription model may not be removable from this screen.

The translation card identifies **M2M100 418M INT8**, its download size, supported target-language count, and CPU processing. Select **Download** to install it, **Verify integrity** when verification is pending, or **Delete** to remove it.

## 5. Transcribing

1. Select **New transcription** in the sidebar.
2. Select **Select file** and choose an audio or video file. The picker lists MP3, WAV, M4A, AAC, FLAC, OGG, MP4, MKV, MOV, AVI, and WEBM. The selected media appears on the page; select **Change file** to replace it.
3. Under **Transcription**, select an installed model in **Model**. A model with a verification error cannot be selected.
4. Select **Processing device**. Choose **Automatic (recommended)** to let the app select an available device, or select an available CPU or GPU device. If the GPU is unavailable, select CPU.
5. Select **Audio language**. Choose **Automatic detection** or the known language. A specific language can help when the recording is clear and consistently spoken in that language.
6. Leave **Task** set to **Transcribe**.
7. Under **Output**, enter a **File name**, choose **Destination folder**, and select one or more **Export formats**. Do not select TSV unless the experimental Python engine is selected; TSV is unavailable for translation.
8. Select **Start transcription**. If an output file with the same name already exists, review the conflict prompt before allowing it to be replaced.
9. Follow the task status and progress. During transcription, the page can show processed media time, elapsed time, estimated remaining time, speed, model, and device. Select **Cancel** to stop when cancellation is available; wait while the app finishes stopping the task.
10. When complete, select an item in **Exported file** if there is more than one result. Select **Open file** to view it or **Open folder** to view its containing folder. Select **New transcription** to start another job.

## 6. Translating

1. Select **New transcription**, then select the media file.
2. Under **Transcription**, select **Audio language** or **Automatic detection** for the spoken source language.
3. Set **Task** to **Translate**, then choose the target in **Translate to**. Source and destination must be different. If they are the same, choose another destination or return to **Transcribe**.
4. Open **AI models** and download **M2M100 418M INT8** under **Translation**. Return to **New transcription** after the model is installed and verified. Translation runs on the CPU.
5. Select an installed Whisper.cpp model, a processing device, a file name, destination folder, and export formats. TSV is not available for translation. Large v3 Turbo does not support Whisper.cpp's built-in translation task; this app's M2M100 translation workflow uses transcription segments and a separate translation step.
6. Select **Start translation**. The task first transcribes the audio, groups transcript segments into contextual text units using sentence endings, pauses, paragraph breaks, and unit length, then translates those units with M2M100 on the CPU. It finally divides the translated text into subtitle cues and aligns them approximately to the source segment times. The page reports transcription progress and translated units as those stages run.
7. When complete, use **Exported file**, **Open file**, or **Open folder** to access the output.

## 7. Export formats

Select one or more formats under **Export formats**. Available choices depend on the selected engine and task.

| Format | What it contains | Choose it when |
| --- | --- | --- |
| TXT | Plain transcript text; for translation, translated text | You need readable text without timing or formatting. |
| SRT | Numbered subtitle cues with start and end times | You need a widely used subtitle file. |
| VTT | WebVTT subtitle cues with timestamps | You need subtitles for a web video player that accepts WebVTT. |
| JSON | Structured transcript and segment data; translated output also includes translation units and subtitles | You need structured data for later processing. |
| TSV | Tab-separated output from the experimental Python Whisper engine | You need the Python engine's tabular output. TSV is unavailable with Whisper.cpp and for translation. |

For subtitles, choose SRT or VTT. Choose TXT for simple reading, or JSON when retaining structured segment data matters. You can select multiple formats for one job. Translation output filenames include the target language code.

## 8. History

1. Select **History** in the sidebar to view completed tasks.
2. Review each entry's source filename, task and language, completion time, model, device, processing time, and output formats.
3. If the task produced several files, select a file in the **Exported file** menu.
4. Select **Open file** to open the result or **Open folder** to open its folder. If a file was moved or deleted, its original location may no longer be available.
5. Select **Remove record** to remove one history entry. Select **Clear history** and confirm to remove all entries. Clearing history does not delete exported files.
6. Select **New transcription** in the empty-history view to return to the new-job screen.

## 9. Settings

The interface defaults to English and supports English, Português (Brasil), Español, and Français. Change it with the selector in the sidebar below **AI Models**. The change takes effect immediately and persists. Interface language and processing languages are independent.

1. Select **Settings** at the bottom of the sidebar.
2. In **Model storage**, review the current folder, used space, available space, and installed model count. Select **Change folder**, then choose **Transfer models** or **Use without transferring**. Select **Open folder** to view the current location.
3. In **Preferences**, set **Default language**, **Default task**, **Default target language**, and **Preferred device**. Select the **Default model** and **Default formats** for each available processing backend. Set **Default output folder** with **Choose**.
4. In **Advanced**, enable **Show experimental Python engine** only if you have configured its Python environment. The option makes that engine available for supported transcription tasks; Python is not used for translation.
5. In **Hardware**, select **Verify again** to check available processing devices. Read the diagnostic summary. Select **Show technical details** or **Copy diagnostic** if you need to share diagnostic information with support. GPU detection does not confirm GPU use in a particular job; check the device shown during processing.
6. Expand **Advanced diagnostics, dependencies, and technical logs** to review detected dependencies or select **Verify again**.
7. In **About**, review the application and Whisper.cpp versions. Select **Open third-party notices** to read notices and license information for distributed components.

## 10. Choosing a transcription model

The catalog sizes below are the exact expected download sizes in the application, shown as decimal MB (MiB in the interface). Actual disk usage can vary slightly because of filesystem allocation.

| Model | Catalog size | General trade-off |
| --- | ---: | --- |
| Tiny | 77.7 MB (74.1 MiB) | Fastest and lowest resource use; recognition quality may be lower. |
| Base | 148.0 MB (141.1 MiB) | Small and fast, with a step up from Tiny. |
| Small | 487.6 MB (464.6 MiB) | Balanced quality and speed; marked Recommended in the app. |
| Medium | 1,533.8 MB (1,462.9 MiB) | Higher expected recognition quality with greater resource use. |
| Large v3 | 3,095.0 MB (2,951.3 MiB) | Prioritizes recognition quality and requires more resources. |
| Turbo | 1,624.6 MB (1,549.3 MiB) | High quality with optimized processing; does not support the Whisper.cpp built-in translate task. |

These are qualitative trade-offs, not minimum hardware requirements or promised accuracy scores. Try Small first for a general balance. If recognition errors remain, try a larger model and compare the output; if processing is too slow or resource use is high, try a smaller one. Recording quality and language also affect results.

### Individual benchmark

One test used an AMD Ryzen 5 5600X, AMD Radeon RX 6600 8 GB, and 24 GB RAM. The media was 3 minutes 41 seconds and 14.7 MB, Portuguese to English, with GPU transcription, M2M100 translation on CPU, and SRT export.

| Model | Total time | Relative speed |
| --- | ---: | ---: |
| Small | 36 seconds | 6.15x |
| Turbo | 53 seconds | 4.18x |
| Large v3 | 63 seconds | 3.51x |

These are individual results, not a universal performance guarantee. Other hardware, drivers, media, settings, and software versions can produce different results.

## 11. Troubleshooting

### GPU is not recognized

1. Confirm that the GPU and its driver support Vulkan.
2. Open **Settings** and select **Verify again** in **Hardware**.
3. Read the diagnostic summary and, if useful, select **Show technical details**.
4. Select **Automatic (recommended)** or choose an available CPU device on **New transcription**. If a GPU job fails and CPU is available, select **Try again with CPU**.

### Model is not installed

1. Open **AI models** and find the required card.
2. Select **Download** and wait for verification to finish.
3. For translation, download **M2M100 418M INT8** in the **Translation** section as well.
4. Return to **New transcription** and select the now available model.

### Download fails

1. Check your internet connection and available disk space.
2. Return to **AI models** and try **Download** again. If the card offers **Repair**, select it to replace an incomplete or damaged user model.
3. Keep the app open while a download is running. Use **Cancel** only when you intend to stop it.

### Not enough storage

1. Open **AI models** and check **Available space** under **Model storage**.
2. Select **Change folder** and choose a location with more free space. Use **Transfer models** to move existing files, or **Use without transferring** to switch locations without moving them.
3. Remove models you no longer need with **Delete** on their cards. Do not remove a model needed by an active task.

### Model integrity check fails

1. On the model card, select **Verify integrity** if that action is available.
2. If the model is reported as corrupted and **Repair** is available, select **Repair** and wait for the download and verification to finish.
3. Check free disk space and retry. Do not use a model while the card reports an error.

### Source and target languages are the same

1. In **New transcription**, set **Translate to** to a language different from **Audio language**.
2. If you do not need translation, set **Task** to **Transcribe**.

### Transcript or translation quality is poor

1. Check that the selected **Audio language** matches the recording, or try **Automatic detection**.
2. Use a clearer recording with less background noise when possible.
3. Try a larger transcription model and compare results. This may take more time and memory.
4. For translation, confirm that the target language is correct. Automatic translation can misinterpret context, names, and specialized terms.

### Cancel a task

1. Select **Cancel** while a task is running if the button is available.
2. Wait for the status to finish changing to cancelled. Do not close the app while it is stopping.
3. Start a new task after cancellation completes. A cancelled task may not produce all requested outputs.

## 12. Frequently asked questions

### Does the app work without internet?

Yes, after the application and required models have been installed. Internet is needed for initial downloads and updates to the application.

### Are my files sent to external servers?

No. Transcription and translation run locally; the application does not upload your media to a transcription server. Internet is used to download the installer and model files.

### Do I need a GPU?

No. Select an available CPU device. A Vulkan-capable GPU and compatible driver are needed only for GPU acceleration.

### Do I need to download every model?

No. Download only the transcription model you want to use. Download M2M100 separately only if you want translation.

### Which model should I use?

Start with Small for a general balance of speed and quality. Try Tiny or Base if you need lower resource use, or Medium, Large v3, or Turbo if you want to compare recognition quality and your computer can handle the additional resources.

### What is the difference between transcription and translation?

**Transcribe** converts speech to text in its spoken language. **Translate** first transcribes the speech, then translates the text into a selected target language with M2M100.

### Is automatic translation always accurate?

No. Translation is generated automatically and can miss meaning, tone, names, or domain-specific terms. Review important translations.

## 13. Known limitations

- Speech recognition can make mistakes, especially with noise, overlapping speakers, accents, uncommon names, or unclear recordings.
- Machine translation can misinterpret meaning and context. Review translations before relying on them.
- Translated subtitle timings are aligned approximately to transcript segments; translated phrases may not fit the original speech timing perfectly.
- GPU and driver compatibility varies. Vulkan detection is a diagnostic, not a guarantee that every GPU is supported or used for every job. Hardware compatibility is not universally certified.
- The published package targets Windows x64. The experimental Python engine requires a separately configured environment.
- The listed media extensions do not guarantee that every file or codec will be readable; input media needs an audio track.
