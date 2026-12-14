# Subsets the demo kit's fonts (examples/demo-kit/fonts) for speed, in place:  python tools/subset-fonts.py <kit fonts dir>
# The kit files (gully-ops sites/routerhouse/src/kit/fonts, Fontsource "latin" subsets, SIL OFL 1.1) carry stylistic sets,
# superiors, fractions and CFF hinting the demos never use: Geist 400 went from 33.4 KB to 11.3 KB.
# Kept: the Fontsource latin range (plus the arrows and maths signs the pages use) and the layout features the pages use:
# kerning, ligatures, marks, tabular figures. Give the kit files with --from <dir> (subsetting its own output again
# changes nothing but is not the source). Needs fontTools (pip install fonttools brotli).
import sys, os, glob
from fontTools import subset

UNICODES = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2215,U+2248,U+2264,U+2265,U+FEFF,U+FFFD'
FEATURES = 'kern,liga,calt,ccmp,locl,mark,mkmk,tnum'

src = sys.argv[sys.argv.index('--from') + 1] if '--from' in sys.argv else None
out = sys.argv[1]
for f in sorted(glob.glob(os.path.join(src or out, '*.woff2'))):
    dst = os.path.join(out, os.path.basename(f))
    subset.main([f, f'--unicodes={UNICODES}', f'--layout-features={FEATURES}', '--no-hinting', '--desubroutinize', '--flavor=woff2', f'--output-file={dst}'])
    print(os.path.basename(f), os.path.getsize(dst))
