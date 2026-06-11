from emergency_rag_engine import (
    search_emergency_context
)

query = """
Patient has severe chest pain,
difficulty breathing,
and sweating.
"""

context = search_emergency_context(query)

print(context[:5000])