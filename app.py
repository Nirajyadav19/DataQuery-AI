import re
import uuid
from pathlib import Path
from typing import List
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sql_agent.query_validator import read_only_select
from sql_agent.query_database import query_result
from sql_agent.query_generator import query_generator
from sql_agent.data_schema import get_database_schema
from sql_agent.create_database import CSVImportError, csv_to_database

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATABASE_DIR = BASE_DIR / "database"
STATIC_DIR = BASE_DIR / "static"

MAX_FILES = 10
MAX_FILE_SIZE = 50 * 1024 * 1024
MAX_TOTAL_SIZE = 100 * 1024 * 1024

DATA_DIR.mkdir(parents=True, exist_ok=True)
DATABASE_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI()
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class QueryModel(BaseModel):
    question: str
    database_name: str

@app.get("/")
async def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.post("/upload-csv")
async def upload_csv(files: List[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="Please select at least one CSV file.")
    if len(files) > MAX_FILES:
        raise HTTPException(status_code=400, detail=f"You can upload a maximum of {MAX_FILES} CSV files.")

    dataset_id = f"dataset_{uuid.uuid4().hex[:12]}"
    database_path = DATABASE_DIR / f"{dataset_id}.db"
    uploaded_file_paths = []
    uploaded_files = []
    total_size = 0

    try:
        for upload in files:
            original_name = Path((upload.filename or "").replace("\\", "/")).name
            if not original_name or not original_name.lower().endswith(".csv"):
                raise HTTPException(status_code=400, detail="Only .csv files are accepted.")

            content = await upload.read(MAX_FILE_SIZE + 1)
            file_size = len(content)
            total_size += file_size

            if file_size > MAX_FILE_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail=f"{original_name} exceeds the 50 MB per-file limit."
                )
            if total_size > MAX_TOTAL_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="The combined upload size cannot exceed 100 MB."
                )
            if not content:
                raise HTTPException(status_code=400, detail=f"{original_name} is empty.")

            saved_path = DATA_DIR / f"{dataset_id}_{len(uploaded_files)}.csv"
            uploaded_file_paths.append(saved_path)
            saved_path.write_bytes(content)
            uploaded_files.append((original_name, saved_path))

        result = csv_to_database(database_path, uploaded_files)
        for saved_path in uploaded_file_paths:
            saved_path.unlink(missing_ok=True)
        return result
    except CSVImportError as error:
        database_path.unlink(missing_ok=True)
        for saved_path in uploaded_file_paths:
            saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(error)) from error
    except HTTPException:
        database_path.unlink(missing_ok=True)
        for saved_path in uploaded_file_paths:
            saved_path.unlink(missing_ok=True)
        raise
    except Exception as error:
        database_path.unlink(missing_ok=True)
        for saved_path in uploaded_file_paths:
            saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Upload failed: {error}") from error
    finally:
        for upload in files:
            await upload.close()


@app.post("/write-query")
async def create_query(input: QueryModel):
    database_name = input.database_name

    if not re.fullmatch(r"dataset_[a-f0-9]{12}", database_name):
        raise HTTPException(
            status_code=400,
            detail="Invalid database name."
        )

    database_path = DATABASE_DIR / f"{database_name}.db"

    if not database_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Upload CSV files before asking a question."
        )

    schema = get_database_schema(str(database_path))

    if not schema:
        raise HTTPException(
            status_code=400,
            detail="The selected database has no queryable tables."
        )

    try:
        query = read_only_select(
            query_generator(input.question, schema)
        )

        result = query_result(query, database_name)

        # Handle SQL execution errors
        if isinstance(result, dict) and "error" in result:
            raise HTTPException(
                status_code=400,
                detail=result["error"]
            )

        # Your query_result() returns a list of dictionaries
        columns = (
            list(result[0].keys())
            if result and isinstance(result[0], dict)
            else []
        )

        return {
            "query": query,
            "result": result,
            "columns": columns,
            "truncated": False
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not answer the question: {error}"
        ) from error

