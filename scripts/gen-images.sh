#!/bin/bash
# NARA demo product imagery — editorial fashion style
# Sequential with retry/backoff to avoid provider rate limits (429).
cd "$(dirname "$0")/.."
mkdir -p public/products
STYLE="premium editorial fashion product photography, warm ivory background, soft diffused studio lighting, minimalist luxury e-commerce, high quality, detailed, no text, no watermark, no person"
declare -A IMGS=(
  [abaya-black]="flowing black open abaya with subtle satin trim, worn on invisible mannequin form"
  [blazer-cream]="cream tailored oversized women's blazer, ghost mannequin"
  [sneakers-white]="minimal white leather sneakers pair, side view"
  [bag-tote]="sand-colored smooth leather structured tote bag"
  [dress-olive]="olive green flowing midi wrap dress, ghost mannequin"
  [scarf-cashmere]="folded taupe cashmere scarf with fine fringe"
  [jacket-denim]="light-wash oversized denim jacket, ghost mannequin"
  [skirt-pleated]="ivory pleated satin midi skirt, ghost mannequin"
  [shirt-white]="crisp white cotton men's oversized shirt, ghost mannequin"
  [loafers-suede]="brown suede tassel loafers pair"
)
for key in abaya-black blazer-cream sneakers-white bag-tote dress-olive scarf-cashmere jacket-denim skirt-pleated shirt-white loafers-suede; do
  if [ -s "public/products/$key.png" ]; then echo "skip $key"; continue; fi
  for attempt in 1 2 3 4 5; do
    echo "gen $key attempt $attempt"
    if z-ai image -p "${IMGS[$key]}, $STYLE" -o "public/products/$key.png" -s 864x1152; then
      echo "OK $key"; break
    fi
    sleep $((attempt * 12))
  done
done
echo "ALL_DONE"
