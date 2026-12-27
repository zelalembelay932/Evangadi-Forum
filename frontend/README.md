# React + Vite

## Google authentication setup

Create an OAuth 2.0 Web application client in Google Cloud Console and add
these authorized JavaScript origins:

- `http://localhost:5173`
- `https://evangadiforum.zelalem.tech`

Copy the Web client ID into `frontend/.env` as
`VITE_GOOGLE_CLIENT_ID`. Set the same client ID on the backend as
`GOOGLE_CLIENT_ID`. These settings are public Web client configuration; do not
add a client secret or private credential to frontend code or environment files.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
