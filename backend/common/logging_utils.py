import json
import logging
from datetime import datetime, timezone


class StructuredFormatter(logging.Formatter):
    """Emit structured JSON log lines for production observability."""

    def format(self, record):
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "code"):
            payload["code"] = record.code
        if hasattr(record, "status_code"):
            payload["status_code"] = record.status_code
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload)
