# QR Logo

Générateur de QR code avec logo personnalisé au centre, en React + Vite.

- Contenu : lien / texte, Wi‑Fi, e‑mail, téléphone
- Logo importé (glisser-déposer), taille réglable, fond adapté à la forme du logo
- Couleurs, points carrés ou ronds, cadre avec étiquette
- Correction d'erreur niveau H (30 %) pour rester lisible malgré le logo
- Export PNG 1024 px

## Développement

```bash
npm install
npm run dev
```

## Déploiement

Chaque push sur `main` construit et publie le site sur GitHub Pages
(workflow `.github/workflows/deploy.yml`).
Dans le dépôt : **Settings → Pages → Source : GitHub Actions**.
