
import re

from fastapi import HTTPException
import sqlglot


def validate_query(query):
    """
    Validates the SQL query to ensure it is safe and does not contain any harmful operations.

    Args:
        query (str): The SQL query to validate.

    Returns:
        bool: True if the query is valid, False otherwise.
    """
    unwanted_keywords = [
        "INSERT",
        "UPDATE",
        "DELETE",
        "DROP",
        "CREATE",
        "ALTER"
    ]
    query_upper = query.upper()
    for keyword in unwanted_keywords:
        if keyword in query_upper:
            return False
    return True

def read_only_select(query: str) -> str:
    sql = query.strip()
    if sql.startswith("```"):
        sql = re.sub(r"^```(?:sql)?\s*|\s*```$", "", sql, flags=re.IGNORECASE).strip()

    try:
        statements = [statement for statement in sqlglot.parse(sql, read="sqlite") if statement]
    except sqlglot.errors.ParseError as error:
        raise HTTPException(status_code=400, detail="The generated SQL could not be parsed.") from error

    if len(statements) != 1 or not isinstance(statements[0], sqlglot.exp.Select):
        raise HTTPException(status_code=400, detail="Only a single SELECT query is allowed.")

    return statements[0].sql(dialect="sqlite")