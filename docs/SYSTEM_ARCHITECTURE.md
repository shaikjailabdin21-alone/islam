# System architecture

React/Vite talks to the Express API through a single Axios client. Express mounts API routes at `/api`, uses centralized CORS and JSON errors, and persists Quran metadata, Ayahs, and translations through Mongoose. Original Arabic and translation collections remain separate. AI/provider and import integrations should be added behind backend services after source licensing and provider configuration are known.
