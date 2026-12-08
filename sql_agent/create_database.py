
from contextlib import closing
from pathlib import Path
import re
import sqlite3
from typing import Sequence

import pandas as pd


class CSVImportError(ValueError):
    pass


def _safe_table_name(filename: str) -> str:
    table_name = re.sub(r"[^a-z0-9_]+", "_", Path(filename).stem.lower()).strip("_")
    if not table_name:
        table_name = "uploaded_data"
    if table_name[0].isdigit():
        table_name = f"table_{table_name}"
    return table_name[:50]


def csv_to_database(
    database_path: Path,
    csv_files: Sequence[tuple[str, Path]],
) -> dict[str, object]:
    if not csv_files:
        raise CSVImportError("Please select at least one CSV file.")

    imported_tables = []
    used_table_names = set()
    total_rows = 0

    with closing(sqlite3.connect(database_path)) as connection:
        with connection:
            for original_name, csv_path in csv_files:
                try:
                    dataframe = pd.read_csv(csv_path)
                except (pd.errors.ParserError, UnicodeDecodeError, ValueError) as error:
                    raise CSVImportError(
                        f"Could not read {original_name}: {error}"
                    ) from error

                if len(dataframe.columns) == 0:
                    raise CSVImportError(
                        f"{original_name} must contain a header row."
                    )
                if len(dataframe) == 0:
                    raise CSVImportError(
                        f"{original_name} does not contain any data rows."
                    )

                base_table_name = _safe_table_name(original_name)
                table_name = base_table_name
                suffix = 2
                while table_name in used_table_names:
                    table_name = f"{base_table_name[:44]}_{suffix}"
                    suffix += 1
                used_table_names.add(table_name)

                dataframe.to_sql(table_name, connection, if_exists="fail", index=False)
                row_count = len(dataframe)
                total_rows += row_count
                imported_tables.append({
                    "filename": original_name,
                    "table_name": table_name,
                    "row_count": row_count,
                    "columns": [str(column) for column in dataframe.columns],
                    "size_bytes": csv_path.stat().st_size,
                })

    return {
        "message": "CSV files uploaded successfully.",
        "database_name": database_path.stem,
        "total_files": len(imported_tables),
        "total_rows": total_rows,
        "files": imported_tables,
    }

def delete_database(database_name: str, database_folder: Path):
    if not database_name:
        return

    if not re.fullmatch(r"dataset_[a-f0-9]{12}", database_name):
        return

    database_path = database_folder / f"{database_name}.db"

    if database_path.exists():
        database_path.unlink()