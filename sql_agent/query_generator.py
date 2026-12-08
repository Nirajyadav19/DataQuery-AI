from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from sql_agent.query_validator import validate_query
from dotenv import load_dotenv
import os

load_dotenv()

llm = ChatGroq(
    model="openai/gpt-oss-20b",
    temperature=0.2,
    api_key=os.getenv("GROQ_API_KEY")
)


def query_generator(question: str, schema: dict):

    prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """
            You are an expert SQLite SQL query generator.

            Your task is to generate SQL queries
            based on the provided database schema.

            DATABASE SCHEMA:
            {schema}

            RULES:
            1. Generate SQLite-compatible SQL.
            2. Use only existing tables and columns.
            3. Generate only SELECT queries.
            4. Never generate INSERT, UPDATE, DELETE, DROP,
               ALTER, CREATE or other modification queries.
            5. Do not invent columns or tables.
            6. Use appropriate JOINs when required.
            7. Return only the SQL query.
            8. Do not include explanations or Markdown.
            """
        ),
        ("human", "{input}")
    ])

    formatted_prompt = prompt.format_messages(
        schema=str(schema),
        input=question
    )

    response = llm.invoke(formatted_prompt)

    if not validate_query(response.content):
        raise ValueError("Generated query is not valid.")

    return response.content
