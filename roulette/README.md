# Salon Zéro

Roulette européenne multijoueur (8 joueurs max) dans le navigateur. Site statique, sans serveur ni étape de build. Jetons fictifs uniquement.

En ligne après fusion dans la branche publiée par GitHub Pages : `https://robb1208.github.io/macro_instagram/roulette/`

## Jouer

1. « Créer une table », puis « Copier le lien » et l'envoyer.
2. Choisir un jeton, toucher le tapis. Les traits et croisements misent sur 2, 3, 4 ou 6 numéros.
3. La première mise lance 30 s de compte à rebours ; la bille part plus tôt si tout le monde est prêt.
4. Après un gain, « Quitte ou double » : deviner la couleur d'une carte, 5 fois au maximum.

## Fonctionnement

- Le navigateur de celui qui crée la table est l'arbitre (`js/engine.js`) : tirages (`crypto.getRandomValues`), soldes, validation des mises.
- Les joueurs s'y connectent en WebRTC avec PeerJS. Le serveur public PeerJS ne sert qu'à la mise en relation.
- Si l'hôte part, un joueur restant reprend la table avec les soldes en cours, en une quinzaine de secondes.

Limites : l'hôte pourrait tricher en modifiant son navigateur, donc à réserver aux amis. Certains réseaux d'entreprise bloquent WebRTC.

## Développer

```sh
python3 -m http.server 8000            # depuis roulette/, puis http://localhost:8000
node --test tests/engine.test.mjs      # règles et moteur
```

`lib/three.min.js` est un paquet réduit de three 0.188.0 (esbuild), `lib/peerjs.min.js` est PeerJS 1.5.5.
