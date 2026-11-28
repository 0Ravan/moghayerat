-- Runtime role: no superuser, no BYPASSRLS => Row Level Security is enforced for the API.
CREATE ROLE moghayerat_app LOGIN PASSWORD 'change-me-app' NOSUPERUSER NOBYPASSRLS;
