#!/bin/bash
# Makes this computer the school computer, with a backup from this drive. READ ME.txt says how.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
exec bash "$here/app/install.sh" --put-back "$here"
