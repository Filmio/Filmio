#!/bin/bash
# Eén regel in AetherEngine 7.85.0 (alleen een meetprogramma, de app gebruikt het niet) is voor de compiler op
# een Intel-Mac te ingewikkeld. Deze regel in stukken knippen; de uitkomst blijft gelijk.
# gebruik: patch-aether.sh <map met derived data>, nadat de pakketten zijn opgehaald
set -e
FILE="$1/SourcePackages/checkouts/AetherEngine/Sources/AetherEngine/Diagnostics/PerFrameBenchmark.swift"
chmod u+w "$FILE" "$(dirname "$FILE")"
python3 - "$FILE" <<'EOF'
import sys
path = sys.argv[1]
text = open(path).read()
start = text.index("        let nals: [[UInt8]] = [[35 << 1, 1, 0x50], sei]")
end = text.index("    private static func deviceName()", start)
new = """        var nals: [[UInt8]] = [[UInt8(70), 1, 0x50], sei]
        for i in 0 ..< 4 {
            var slice: [UInt8] = [UInt8(38), 1]
            for n in 0 ..< sliceBytes / 4 {
                let step: UInt8 = UInt8(truncatingIfNeeded: n &* 7 &+ i)
                let value: UInt8 = UInt8(0x11) &+ step
                slice.append(value | 1)
            }
            nals.append(slice)
        }
        var out: [UInt8] = []
        for nal in nals {
            let count: Int = nal.count
            out.append(UInt8((count >> 24) & 0xFF))
            out.append(UInt8((count >> 16) & 0xFF))
            out.append(UInt8((count >> 8) & 0xFF))
            out.append(UInt8(count & 0xFF))
            out.append(contentsOf: nal)
        }
        return out
    }

"""
text = text[:start] + new + text[end:]

# Xcode 26.6 keurt in de release-bouw het doorgeven van 'key' af: geef de getallen zelf door
def swap(old, new):
    global text
    assert text.count(old) == 1, old
    text = text.replace(old, new)
swap("func median(_ key: KeyPath<FrameUpscaler.StageTimes, Double>) -> Double {", "func median(_ values: [Double]) -> Double {")
swap("let sorted = steps.map { $0[keyPath: key] }.sorted()", "let sorted = values.sorted()")
for name in ("ml", "edge", "metalGPU"):
    swap("median(\\.%s)" % name, "median(steps.map { $0.%s })" % name)
open(path, "w").write(text)
EOF
echo "AetherEngine aangepast"

# KSPlayer 2.3.4: getallen in HDR-gegevens passen niet altijd in 16 bits, en dan stopt de app. Afkappen in plaats van stoppen.
KS="$1/SourcePackages/checkouts/KSPlayer/Sources/KSPlayer/MEPlayer"
if [ -d "$KS" ]; then
  chmod -R u+w "$KS"
  sed -i '' -E 's/UInt(16|32)\(data\./UInt\1(clamping: data./g' "$KS/FFmpegDecode.swift"
  grep -q 'UInt16(clamping: data.MaxCLL)' "$KS/FFmpegDecode.swift"
  # Lukt een beeldfilter niet, dan de rest van de film zonder filter in plaats van het half gemaakte filter gebruiken
  python3 - "$KS/Filter.swift" <<'EOF'
import sys
path = sys.argv[1]
text = open(path).read()
def swap(old, new):
    global text
    assert text.count(old) == 1, old
    text = text.replace(old, new)
swap("    private var filters: String?\n", "    private var filters: String?\n    private var broken = false\n")
swap("            if !setup(filters: filters) {\n", "            broken = !setup(filters: filters)\n            if broken {\n")
swap("        let ret = av_buffersrc_add_frame_flags(", "        if broken {\n            completionHandler(inputFrame)\n            return\n        }\n        let ret = av_buffersrc_add_frame_flags(")
open(path, "w").write(text)
EOF
  echo "KSPlayer aangepast"
fi
