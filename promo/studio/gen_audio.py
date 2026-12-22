import asyncio
import json
import math
import os
import struct
import subprocess
import sys
import wave
import imageio_ffmpeg

SEGMENTS = [
    {
        "id": "s0",
        "text": "每天晚上忘了续抖音火花，翻几十个聊天列表一个个找，真的很麻烦。",
        "subtitle": "翻几十个聊天找谁没续火花？太麻烦了"
    },
    {
        "id": "s1",
        "text": "所以我写了一个完全免费的油猴浏览器插件，Mac 和 Windows 都能直接装，打开抖音网页版就能用。",
        "subtitle": "完全免费油猴插件 · Mac/Win 浏览器直接用"
    },
    {
        "id": "s2",
        "text": "一键自动滚动扫描全部私信，自动过滤普通群聊，直接识别火焰颜色，快熄灭的灰火花自动置顶。",
        "subtitle": "全量扫描私信 · 自动识别灰火花并置顶"
    },
    {
        "id": "s3",
        "text": "还能在本地分析你点赞过的视频喜好，告别干巴巴发字，支持文字或直接发出原生视频封面卡片，全选好友一次搞定。",
        "subtitle": "本地分析喜好 · 原生视频卡片 / 文字双模式"
    },
    {
        "id": "s4",
        "text": "所有数据只保存在本地浏览器，不上传任何服务器，完全免费开源。",
        "subtitle": "100% 本地运行 · 免费开源油猴插件"
    }
]

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(OUT_DIR, "audio")
os.makedirs(AUDIO_DIR, exist_ok=True)
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def get_duration(path):
    cmd = [FFMPEG, "-i", path]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    for line in res.stderr.splitlines():
        if "Duration:" in line:
            part = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = part.split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    return 3.5


async def synthesize_edge(text, out_mp3):
    import edge_tts
    communicate = edge_tts.Communicate(text, voice="zh-CN-YunxiNeural", rate="+14%", pitch="+2Hz")
    await communicate.save(out_mp3)


def synthesize_mac_fallback(text, out_mp3):
    aiff_path = out_mp3.replace(".mp3", ".aiff")
    subprocess.run(["say", "-v", "Tingting", "-r", "215", "-o", aiff_path, text], check=True)
    subprocess.run([FFMPEG, "-y", "-i", aiff_path, "-b:a", "192k", out_mp3], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    if os.path.exists(aiff_path):
        os.remove(aiff_path)


async def main():
    use_edge = True
    timeline = []
    concat_inputs = []
    cur_t = 0.25  # 开头留 0.25s 节奏缓冲

    # 生成开头静音
    intro_sil = os.path.join(AUDIO_DIR, "sil_intro.mp3")
    subprocess.run(
        [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "0.25", "-q:a", "4", intro_sil],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
    )
    concat_inputs.append(intro_sil)

    gap_sil = os.path.join(AUDIO_DIR, "sil_gap.mp3")
    subprocess.run(
        [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "0.28", "-q:a", "4", gap_sil],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
    )

    for idx, seg in enumerate(SEGMENTS):
        mp3_path = os.path.join(AUDIO_DIR, f"{seg['id']}.mp3")
        if not os.path.exists(mp3_path) or os.path.getsize(mp3_path) < 1000:
            if use_edge:
                try:
                    await synthesize_edge(seg["text"], mp3_path)
                except Exception as e:
                    print(f"edge-tts failed ({e}), falling back to macOS Tingting voice", file=sys.stderr)
                    use_edge = False
                    synthesize_mac_fallback(seg["text"], mp3_path)
            else:
                synthesize_mac_fallback(seg["text"], mp3_path)

        dur = get_duration(mp3_path)
        start_t = cur_t
        end_t = start_t + dur + 0.28
        timeline.append({
            "id": seg["id"],
            "index": idx,
            "start": round(start_t, 3),
            "end": round(end_t, 3),
            "duration": round(end_t - start_t, 3),
            "text": seg["text"],
            "subtitle": seg["subtitle"]
        })
        concat_inputs.append(mp3_path)
        concat_inputs.append(gap_sil)
        cur_t = end_t

    # 结尾多留 0.6s 画面定格
    outro_sil = os.path.join(AUDIO_DIR, "sil_outro.mp3")
    subprocess.run(
        [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "0.6", "-q:a", "4", outro_sil],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
    )
    concat_inputs.append(outro_sil)
    total_duration = round(cur_t + 0.6, 3)

    # 合并配音轨
    list_file = os.path.join(AUDIO_DIR, "concat.txt")
    with open(list_file, "w", encoding="utf-8") as f:
        for p in concat_inputs:
            f.write(f"file '{p}'\n")

    voice_mp3 = os.path.join(AUDIO_DIR, "voice_full.mp3")
    subprocess.run(
        [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", list_file, "-ar", "44100", "-ac", "2", "-b:a", "192k", voice_mp3],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True
    )

    # 用 Python 生成轻快科技感低音量电子底噪节拍 WAV，与人声混音
    bgm_wav = os.path.join(AUDIO_DIR, "bgm.wav")
    sr = 44100
    n_samples = int(total_duration * sr)
    chords = [
        (220.0, 277.18, 329.63),  # A major-ish tech pad
        (196.0, 246.94, 293.66),  # G
        (174.61, 220.0, 261.63),  # F
        (164.81, 207.65, 246.94), # E
    ]
    with wave.open(bgm_wav, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(n_samples):
            t = i / sr
            beat = t % 0.5
            kick = 0.09 * math.sin(2 * math.pi * (95 - 55 * min(1.0, beat * 6)) * beat) * math.exp(-beat * 12)
            chord = chords[int(t // 2.0) % len(chords)]
            pad = sum(0.018 * math.sin(2 * math.pi * f * t) for f in chord)
            arp_freq = chord[int(t * 4) % len(chord)] * 2.0
            arp = 0.016 * math.sin(2 * math.pi * arp_freq * t) * math.exp(-(t % 0.25) * 9)
            fade = min(1.0, t / 0.4, max(0.0, (total_duration - t) / 0.8))
            val = max(-0.95, min(0.95, (kick + pad + arp) * fade))
            frames += struct.pack("<h", int(val * 32767))
        wf.writeframes(frames)

    mixed_audio = os.path.join(AUDIO_DIR, "final_audio.m4a")
    subprocess.run([
        FFMPEG, "-y",
        "-i", voice_mp3,
        "-i", bgm_wav,
        "-filter_complex", "[0:a]volume=1.15[v];[1:a]volume=0.75[b];[v][b]amix=inputs=2:duration=first:dropout_transition=2",
        "-c:a", "aac", "-b:a", "192k",
        mixed_audio
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

    meta = {
        "totalDuration": total_duration,
        "ttsEngine": "edge-tts (zh-CN-YunxiNeural)" if use_edge else "macOS Tingting",
        "audioPath": mixed_audio,
        "ffmpegPath": FFMPEG,
        "timeline": timeline
    }
    meta_path = os.path.join(OUT_DIR, "timeline.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
