#!/bin/bash
# Regenerate the standard shadcn/ui (New York) scaffold used by nara.
# src/components/ui is unmodified scaffold — safe to regenerate.
set -e
bunx --bun shadcn@latest init --yes --base-color neutral || true
bunx --bun shadcn@latest add --yes \
  accordion alert alert-dialog aspect-ratio avatar badge breadcrumb button calendar card carousel chart checkbox \
  collapsible command context-menu dialog drawer dropdown-menu form hover-card input input-otp label menubar \
  navigation-menu pagination popover progress radio-group resizable scroll-area select separator sheet sidebar \
  skeleton slider sonner switch table tabs textarea toast toaster toggle toggle-group tooltip
echo "UI scaffold restored."
