/**
 * Electron 离屏逐帧渲染脚本 -> 管道直出 FFmpeg 合成 1080x1920 30fps MP4 宣传视频
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const STUDIO_DIR = __dirname;
const TIMELINE_PATH = path.join(STUDIO_DIR, 'timeline.json');
const OUTPUT_MP4 = path.join(STUDIO_DIR, '..', 'douyin-spark-promo.mp4');
const FPS = 30;
const WIDTH = 1080;
const HEIGHT = 1920;

app.commandLine.appendSwitch('disable-gpu-sandbox');

app.whenReady().then(async () => {
  try {
    const meta = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf-8'));
    const totalDuration = meta.totalDuration;
    const totalFrames = Math.ceil(totalDuration * FPS);
    const ffmpegExe = meta.ffmpegPath;
    const audioPath = meta.audioPath;

    console.log(`Starting render: ${totalFrames} frames (${totalDuration}s @ ${FPS}fps)...`);

    const win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      enableLargerThanScreen: true,
      webPreferences: {
        offscreen: true,
        contextIsolation: false,
        nodeIntegration: false
      }
    });

    await win.loadFile(path.join(STUDIO_DIR, 'scene.html'));
    await new Promise((r) => setTimeout(r, 400));
    await win.webContents.executeJavaScript(`window.setTimeline(${JSON.stringify(meta.timeline)})`);

    // 启动 FFmpeg，直接通过 stdin 接收 PNG 帧流并合成音频
    const ffmpeg = spawn(ffmpegExe, [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(FPS),
      '-i', '-',
      '-i', audioPath,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      OUTPUT_MP4
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffmpegErr = '';
    ffmpeg.stderr.on('data', (chunk) => {
      ffmpegErr += chunk.toString();
    });

    const writeFrame = (buf) =>
      new Promise((resolve, reject) => {
        if (!ffmpeg.stdin.write(buf)) {
          ffmpeg.stdin.once('drain', resolve);
        } else {
          resolve();
        }
      });

    for (let f = 0; f < totalFrames; f++) {
      const t = f / FPS;
      const dataUrl = await win.webContents.executeJavaScript(
        `(() => { window.renderFrame(${t.toFixed(4)}); return document.getElementById('stage').toDataURL('image/png'); })()`
      );
      const base64 = dataUrl.slice('data:image/png;base64,'.length);
      await writeFrame(Buffer.from(base64, 'base64'));
      if (f % 90 === 0 || f === totalFrames - 1) {
        console.log(`Rendered frame ${f + 1}/${totalFrames}`);
      }
    }

    ffmpeg.stdin.end();

    await new Promise((resolve, reject) => {
      ffmpeg.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code}: ${ffmpegErr.slice(-500)}`));
      });
    });

    console.log('SUCCESS:', OUTPUT_MP4);
    app.quit();
  } catch (err) {
    console.error('RENDER FAILED:', err);
    app.exit(1);
  }
});
