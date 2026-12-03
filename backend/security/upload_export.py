"""
Secure file upload validation (OOXML `.xlsx` signature, size, and decompression bomb guard)
and spreadsheet formula-injection neutralization for Excel exports.
"""

from __future__ import annotations

import os
import zipfile
from typing import Any

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB strict limit
MAX_BULK_IMPORT_ROWS = 2000
MAX_DECOMPRESSED_XML_BYTES = 25 * 1024 * 1024  # ZIP bomb guard

ALLOWED_EXCEL_EXTENSIONS = {'.xlsx'}
ALLOWED_EXCEL_MIME_TYPES = {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',  # some browsers send generic stream for xlsx
    '',
}

FORMULA_PREFIXES = ('=', '+', '-', '@', '\t', '\r')


class FileSecurityError(Exception):
    """Raised when an uploaded file fails extension, signature, size, or safety checks."""


def sanitize_spreadsheet_cell(value: Any) -> Any:
    """
    Neutralize Excel/CSV DDE and formula injection payloads (values starting with =, +, -, @, tab, CR).
    Preserves pure numbers (`int`/`float`).
    """
    if value is None or isinstance(value, (int, float)):
        return value
    text = str(value)
    if text and text.lstrip().startswith(FORMULA_PREFIXES):
        return "'" + text
    return text


def validate_uploaded_excel(file_obj) -> None:
    """
    Validate uploaded `.xlsx` before opening in `openpyxl`:
    1. Enforce size limit (<= 5 MB).
    2. Validate `.xlsx` extension and safe content-type.
    3. Verify ZIP / OOXML magic bytes (`PK\\x03\\x04`) and internal OOXML structure (`[Content_Types].xml`).
    4. Guard against ZIP bombs by bounding total uncompressed entry size.
    """
    if not file_obj:
        raise FileSecurityError("No file provided.")

    filename = os.path.basename(getattr(file_obj, 'name', '') or '')
    _, ext = os.path.splitext(filename.lower())
    if ext not in ALLOWED_EXCEL_EXTENSIONS:
        raise FileSecurityError("Only valid .xlsx Excel files are permitted.")

    size = getattr(file_obj, 'size', None)
    if size is not None and size > MAX_UPLOAD_BYTES:
        raise FileSecurityError("Uploaded file exceeds the 5 MB security size limit.")

    content_type = (getattr(file_obj, 'content_type', '') or '').lower().split(';')[0].strip()
    if content_type not in ALLOWED_EXCEL_MIME_TYPES:
        raise FileSecurityError("Invalid MIME type for .xlsx upload.")

    pos = file_obj.tell()
    try:
        header = file_obj.read(4)
        if header != b'PK\x03\x04':
            raise FileSecurityError("File signature mismatch: invalid OOXML .xlsx container.")
        file_obj.seek(0)

        with zipfile.ZipFile(file_obj, 'r') as zf:
            names = zf.namelist()
            if '[Content_Types].xml' not in names:
                raise FileSecurityError("Missing OOXML manifest in uploaded spreadsheet.")
            total_uncompressed = sum(info.file_size for info in zf.infolist())
            if total_uncompressed > MAX_DECOMPRESSED_XML_BYTES:
                raise FileSecurityError("Uploaded archive exceeds safe decompressed size limit.")
    except zipfile.BadZipFile as exc:
        raise FileSecurityError("Corrupted or invalid .xlsx archive.") from exc
    finally:
        file_obj.seek(pos)
