#!/usr/bin/env python3
"""Renders the Taxi Translator voice lines with Microsoft Edge neural voices (free, via the edge-tts package).

Driver (a Turkish taxi driver, male): tr-TR-AhmetNeural, for his Turkish lines and, with a Turkish
accent, for the English versions of what he says. Glasses (female, assistant-like): tr-TR-EmelNeural for
my Turkish phrases ("Play it aloud") and en-US-AvaNeural for the in-ear alert.

Usage:  python3 -m venv .ttsenv && .ttsenv/bin/pip install edge-tts
        .ttsenv/bin/python tools/render-voice-lines-edge.py
Needs ffmpeg. Writes Assets/GeneratedSFX/VO_*.wav (44.1 kHz mono, same names the Lens already uses)."""
import asyncio, os, subprocess, tempfile
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "Assets", "GeneratedSFX")

DRIVER = dict(voice="tr-TR-AhmetNeural", rate="-6%", pitch="-4Hz")
# English lines are written in Turkish spelling so the Turkish voice says real English words with a Turkish accent
# (plain English text read by a Turkish voice comes out garbled). Subtitles still show the normal English.
DRIVER_EN = dict(voice="tr-TR-AhmetNeural", rate="-8%", pitch="-4Hz")
GLASSES_TR = dict(voice="tr-TR-EmelNeural", rate="-4%", pitch="+0Hz")
GLASSES_EN = dict(voice="en-US-AvaNeural", rate="-2%", pitch="+0Hz")

LINES = [
    ("VO_Driver_WhereTo_TR", DRIVER, "Nereye gidiyoruz?"),
    ("VO_Driver_WhereTo_EN", DRIVER_EN, "Ver ar vi going?"),
    ("VO_Me_Hotel_TR", GLASSES_TR, "Çırağan Sarayı oteline, lütfen."),
    ("VO_Driver_Price_TR", DRIVER, "Tamam. Üç yüz avro."),
    ("VO_Driver_Price_EN", DRIVER_EN, "Okey. Dets tri handred yuros."),
    ("VO_Me_Polite_TR", GLASSES_TR, "Anladım, beni kandırmaya çalıştınız. Sorun değil. Lütfen normal fiyat, otuz avro."),
    ("VO_Driver_Agree_TR", DRIVER, "Tamam, otuz avro."),
    ("VO_Driver_Agree_EN", DRIVER_EN, "Okey. Törti yuros."),
    ("VO_InEar_SuspiciousTurn_EN", GLASSES_EN, "Suspicious turn."),
    ("VO_Me_WhyTurn_TR", GLASSES_TR, "Neden buradan döndünüz?"),
    ("VO_Driver_Explain_TR", DRIVER, "Kusura bakmayın, öbür sokakta küçük bir etkinlik var, yol kapalı, o yüzden buradan döndüm."),
    ("VO_Driver_Explain_EN", DRIVER_EN, "Sori, zers e smol ivent on di ader strit. İts klozd, so ay törnd hiyr."),
]

async def main(only):
    tmp = tempfile.mkdtemp()
    for name, v, text in LINES:
        if only and name not in only:
            continue
        mp3 = os.path.join(tmp, name + ".mp3")
        await edge_tts.Communicate(text, v["voice"], rate=v["rate"], pitch=v["pitch"]).save(mp3)
        wav = os.path.join(OUT, name + ".wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp3, "-af", "loudnorm=I=-18:TP=-1.5:LRA=11",
                        "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", wav], check=True)
        print(name, v["voice"])

if __name__ == "__main__":
    import sys
    asyncio.run(main(set(sys.argv[1:])))
