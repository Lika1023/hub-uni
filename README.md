# Hub Uni

App web (PWA) : cours, devoirs, remises, examens, tâches perso. Synchro iPhone + ordi via un dépôt GitHub privé (`hub-uni-data`).

Aucune donnée personnelle dans ce dépôt : uniquement le code.

## Veille Brio (script `brio.user.js`, v1.5)

À chaque ouverture de Brio (au plus une fois aux 10 min), le script lit les cours de la session la plus récente avec la connexion Brio déjà ouverte :

- **Documents** : chaque nouveau fichier est téléchargé dans `Téléchargements/Brio/<session>/<cours>/<module>/`.
- **Évaluations** : ajoutées ou mises à jour dans le hub (dates, pondérations).
- **Avis et forums** : ajoutés au fil « Nouveautés Brio » du tableau de bord.
- **Notification** : « 3 nouveaux documents en GIN-3220 ».
- **Plan des semaines** : chaque séance datée de « Contenu et activités » devient une tâche 📖 du cours (« Sem. 3 · Séance 03 : … ») au jour de la séance, avec dans les notes ce qu'il faut lire, regarder et faire.

Menu Tampermonkey : *vérifier Brio maintenant*, *🧪 mode test (cours simulé)*, *📖 plan des semaines d'une autre session (sans téléchargement)*, *retirer le cours simulé*, *veille auto (activer/désactiver)*, *dernière veille*.

### Réglages Tampermonkey (une fois)

Tableau de bord Tampermonkey › Paramètres › Mode de configuration : **Avancé** › section **Téléchargements BETA** :
- Mode de téléchargement : **API du navigateur** (nécessaire pour les sous-dossiers) ; accepter la permission « Téléchargements ».
- Extensions autorisées (une par ligne, avec le point) : `.pdf`, `.pptx`, `.ppt`, `.docx`, `.doc`, `.xlsx`, `.xls`, `.zip`, `.txt`, `.csv`, `.mp4`, `.py`, `.cpp`, `.h`.

Dans Chrome/Edge, désactiver « Toujours demander où enregistrer les fichiers ».

### Envoyer les fichiers dans OneDrive (Windows, une fois)

Dans PowerShell (pas besoin d'être administrateur) :

```powershell
$od = if ($env:OneDriveCommercial) { $env:OneDriveCommercial } else { $env:OneDrive }; if (-not $od) { throw "OneDrive introuvable" }; $src = "$env:USERPROFILE\Downloads\Brio"; New-Item -ItemType Directory -Force "$od\Brio" | Out-Null; if (Test-Path $src) { Move-Item "$src\*" "$od\Brio" -Force; Remove-Item $src -Recurse -Force }; cmd /c mklink /J "$src" "$od\Brio"
```

`Téléchargements\Brio` devient un raccourci (jonction) vers `OneDrive\Brio` : tout ce que le script télécharge y atterrit, rangé par session (`H27`, `A27`…) puis par cours. Les autres téléchargements ne changent pas.
