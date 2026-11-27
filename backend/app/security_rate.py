"""Plafonds légers propres aux tickets (anti-spam de messages)."""
from app.rate_limit import RateLimiter

# 30 actions par minute et par (utilisateur, IP) : très au-dessus d'un usage
# humain de support, assez bas pour bloquer un script qui flooderait.
message_limiter = RateLimiter(limit=30, window_seconds=60)
