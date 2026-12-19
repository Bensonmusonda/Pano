import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("pano.errors")


class AppError(Exception):
    def __init__(
        self,
        message: str,
        status_code: int = 400,
        code: str = "BAD_REQUEST",
        field_errors: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.field_errors = field_errors


def build_error_payload(
    code: str,
    message: str,
    field_errors: dict[str, str] | None = None,
) -> dict[str, Any]:
    error_obj: dict[str, Any] = {
        "code": code,
        "message": message,
    }
    if field_errors:
        error_obj["fieldErrors"] = field_errors
    return {
        "error": error_obj,
        "detail": message,
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(exc.code, exc.message, exc.field_errors),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        field_errors: dict[str, str] = {}
        first_msg = "Please check the details you entered and try again."
        for idx, err in enumerate(exc.errors()):
            loc = [str(p) for p in err.get("loc", []) if p not in ("body", "query", "path")]
            key = ".".join(loc) if loc else f"field_{idx}"
            raw_msg = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
            if raw_msg.startswith("Input should be"):
                clean_msg = "Please enter a valid value."
            else:
                clean_msg = raw_msg
            field_errors[key] = clean_msg
            if idx == 0 and clean_msg and len(clean_msg) <= 140:
                first_msg = clean_msg
        return JSONResponse(
            status_code=422,
            content=build_error_payload("VALIDATION_ERROR", first_msg, field_errors),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code_map = {
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            413: "PAYLOAD_TOO_LARGE",
            429: "RATE_LIMITED",
        }
        code = code_map.get(exc.status_code, "HTTP_ERROR")
        if exc.status_code >= 500:
            msg = "Something went wrong on our side. Please try again in a moment."
        else:
            msg = str(exc.detail) if exc.detail else "Request could not be completed."
        return JSONResponse(
            status_code=exc.status_code,
            content=build_error_payload(code, msg),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
        return JSONResponse(
            status_code=500,
            content=build_error_payload(
                "INTERNAL_ERROR",
                "Something went wrong on our side. Please try again in a moment.",
            ),
        )
