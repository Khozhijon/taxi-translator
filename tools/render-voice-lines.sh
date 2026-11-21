#!/bin/zsh
# Renders the Taxi Translator voice lines with macOS TTS. Run in your own terminal (the agent sandbox blocks `say`).
set -e
cd "$(dirname "$0")/.."
mkdir -p Assets/GeneratedSFX
T=$(mktemp -d)
say -v Yelda -o "$T/VO_Driver_WhereTo_TR.aiff" "Nereye gidiyoruz?"
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_WhereTo_TR.aiff" "Assets/GeneratedSFX/VO_Driver_WhereTo_TR.wav"
say -v Samantha -o "$T/VO_Driver_WhereTo_EN.aiff" "Where are we going?"
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_WhereTo_EN.aiff" "Assets/GeneratedSFX/VO_Driver_WhereTo_EN.wav"
say -v Yelda -o "$T/VO_Me_Hotel_TR.aiff" "Çırağan Sarayı oteline, lütfen."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Me_Hotel_TR.aiff" "Assets/GeneratedSFX/VO_Me_Hotel_TR.wav"
say -v Yelda -o "$T/VO_Driver_Price_TR.aiff" "Tamam. Üç yüz avro."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Price_TR.aiff" "Assets/GeneratedSFX/VO_Driver_Price_TR.wav"
say -v Samantha -o "$T/VO_Driver_Price_EN.aiff" "OK. That's three hundred euros."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Price_EN.aiff" "Assets/GeneratedSFX/VO_Driver_Price_EN.wav"
say -v Yelda -o "$T/VO_Me_Polite_TR.aiff" "Anladım, beni kandırmaya çalıştınız. Sorun değil. Lütfen normal fiyat, otuz avro."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Me_Polite_TR.aiff" "Assets/GeneratedSFX/VO_Me_Polite_TR.wav"
say -v Yelda -o "$T/VO_Driver_Agree_TR.aiff" "Tamam, otuz avro."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Agree_TR.aiff" "Assets/GeneratedSFX/VO_Driver_Agree_TR.wav"
say -v Samantha -o "$T/VO_Driver_Agree_EN.aiff" "OK, thirty euros."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Agree_EN.aiff" "Assets/GeneratedSFX/VO_Driver_Agree_EN.wav"
say -v Samantha -o "$T/VO_InEar_SuspiciousTurn_EN.aiff" "Suspicious turn."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_InEar_SuspiciousTurn_EN.aiff" "Assets/GeneratedSFX/VO_InEar_SuspiciousTurn_EN.wav"
say -v Yelda -o "$T/VO_Me_WhyTurn_TR.aiff" "Neden buradan döndünüz?"
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Me_WhyTurn_TR.aiff" "Assets/GeneratedSFX/VO_Me_WhyTurn_TR.wav"
say -v Yelda -o "$T/VO_Driver_Explain_TR.aiff" "Kusura bakmayın, öbür sokakta küçük bir etkinlik var, yol kapalı, o yüzden buradan döndüm."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Explain_TR.aiff" "Assets/GeneratedSFX/VO_Driver_Explain_TR.wav"
say -v Samantha -o "$T/VO_Driver_Explain_EN.aiff" "Sorry, there's a small event on the other street, it's closed, so I turned here."
afconvert -f WAVE -d LEI16@44100 -c 1 "$T/VO_Driver_Explain_EN.aiff" "Assets/GeneratedSFX/VO_Driver_Explain_EN.wav"
ls -l Assets/GeneratedSFX/VO_*.wav
echo "Done: $(ls Assets/GeneratedSFX/VO_*.wav | wc -l) voice lines"
