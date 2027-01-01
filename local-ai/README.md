# Optional local Python prototype

Run `python local-ai/server.py` from the repository root; open the address printed by the server. Run `python local-ai/evaluate.py` for the Python regression suite.

By default, the prototype uses heuristic reply triage. The optional model adapter is configured through OPENAI_API_KEY and OPENAI_MODEL environment variables; see interpret.py for exact configuration. The model's response is advisory and does not determine the evidence validation result. No live model evaluation has been performed. Never use real customer data in this prototype.
