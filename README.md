# Nationale Teams

Beheerapp voor de nationale horseballteams: teams, kalender, aanwezigheden, portefeuilles en lijsten.

- Adres: https://horseball-belgium.github.io/nationale-teams/
- De gegevens staan in Supabase, achter een login. In deze repository staan geen namen of bedragen.
- `training.html` is de pagina achter de WhatsApp-link waarop spelers hun aanwezigheid laten weten.
- `databank/` bevat de opbouw van de databank. Rechten per gebruiker staan in de tabel `beheerders`; de eerste gebruiker krijgt rol `alles` via SQL, de rest via het scherm Gebruikers.
- `vendor/` bevat ongewijzigde bibliotheken: supabase-js 2.121.0, jsPDF 4.2.1 en jspdf-autotable 5.0.x (alle MIT).
- `.github/workflows/wakker-houden.yml` voorkomt dat de gratis databank in pauze gaat.
