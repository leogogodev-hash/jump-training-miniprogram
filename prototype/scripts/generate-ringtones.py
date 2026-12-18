"""Generate the three original short, offline timer sounds (16 kHz mono WAV)."""
from pathlib import Path
import math
import struct
import wave

RATE = 16000
OUTPUT = Path(__file__).resolve().parents[1] / 'assets'


def render(name, length, notes, voice):
    samples = []
    for index in range(round(length * RATE)):
        time = index / RATE
        value = 0.0
        for start, duration, begin, end in notes:
            local = time - start
            if not 0 <= local < duration:
                continue
            progress = local / duration
            frequency = begin + (end - begin) * progress
            phase = 2 * math.pi * (begin * local + (end - begin) * local * progress / 2)
            envelope = min(1.0, local * 70) * min(1.0, (duration - local) * 25)
            if voice == 'duck':
                buzz = math.sin(phase) + .42 * math.sin(2 * phase) + .23 * math.sin(3 * phase)
                value += .30 * envelope * (0.74 + .26 * math.sin(2 * math.pi * 28 * local)) * buzz
            elif voice == 'spring':
                value += .35 * envelope * (math.sin(phase) + .24 * math.sin(2 * phase))
            else:
                brass = math.sin(phase) + .35 * math.sin(2 * phase) + .15 * math.sin(3 * phase)
                value += .24 * envelope * brass
        samples.append(struct.pack('<h', round(max(-.95, min(.95, value)) * 32767)))
    with wave.open(str(OUTPUT / name), 'wb') as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(b''.join(samples))


render('timer-duck.wav', 1.58, [
    (.00, .28, 540, 250), (.34, .28, 570, 220), (.72, .26, 610, 270),
    (1.03, .38, 690, 180),
], 'duck')
render('timer-spring.wav', 1.74, [
    (.00, .40, 250, 790), (.46, .38, 780, 240), (.89, .37, 300, 940),
    (1.30, .34, 920, 190),
], 'spring')
render('timer-fanfare.wav', 1.82, [
    (.00, .20, 392, 392), (.24, .20, 523, 523), (.48, .20, 659, 659),
    (.74, .18, 784, 784), (1.00, .64, 1047, 1047),
], 'fanfare')
