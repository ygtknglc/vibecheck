<h1 align="center">VibeCheck</h1>

<p align="center">
  <b>Ends the "so, what should we do?" chat.</b><br>
  Find something to do, vote on it with your friends, and settle on a time that works for everyone.
</p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

<p align="center"><img src="docs/images/hero.jpg" width="850" alt="Three VibeCheck screens: chats, an activity idea card and a confirmed group plan"></p>

<p align="center"><sub>The interface is in Turkish. Screenshots use made-up people and groups.</sub></p>

## How it works

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/step-1.jpg" alt="An activity card with a photo, a skip button and a like button"></td>
    <td width="33%" valign="top"><img src="docs/images/step-2.jpg" alt="A group poll with two activity ideas"></td>
    <td width="33%" valign="top"><img src="docs/images/step-3.jpg" alt="A confirmed plan with date, time and place"></td>
  </tr>
  <tr>
    <td valign="top"><b>1. Swipe</b><br>Say who is coming, what setting you like and your budget. Swipe right on ideas you like, left on the rest.</td>
    <td valign="top"><b>2. Vote</b><br>Add ideas in the group chat. Everyone picks their favorites and the times they are free.</td>
    <td valign="top"><b>3. Meet</b><br>The app picks the most popular idea and the earliest time that suits everyone.</td>
  </tr>
</table>

**Friends don't need an account to vote.** Share a link, and they can choose the ideas and days that suit them.

## What else is inside

- **Suggestions that learn:** the more you swipe, the closer ideas get to your taste. Season, time of day and weather count too.
- **Say what you feel like:** type it on the home screen ("sea air", in Turkish: "deniz havası") and get four matching activities. The same on-server model reads it; "at home", "outside" and "no money" work as filters.
- **Chat:** group chats and private messages between friends.
- **Events and open invitations:** publish an event, or ask who wants to join you.
- **Memories:** keep photos of the plans you completed in an album.
- **Privacy controls:** choose who sees your posts, block or report people, download your data or delete your account.

## Try it on your computer

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 22.12 or later (24 recommended). No API key is needed.

```sh
git clone https://github.com/ygtknglc/vibecheck.git
cd vibecheck
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 and create an account. It is stored only in your local database.

For better suggestions, download the language model once (about 135 MB). Without it, the app still works.

```sh
npm run model:download
```

---

## Technical details

**Stack:** TypeScript, React 19, Express 4, SQLite, Transformers.js. The model is fine-tuned with Python and PyTorch.

### Recommendation model

Ideas are ranked with a sentence-embedding model: it turns text into numbers so that similar meanings land close together. VibeCheck fine-tunes [`multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small) on Turkish and English descriptions of its 212 activities and runs it on its own server.

| Model | Recall@5 | MRR@10 |
|---|---|---|
| Base model | 53.7% | 0.517 |
| Fine-tuned | **64.6%** | **0.565** |
| Fine-tuned, 8-bit (the form the server loads) | 63.9% | 0.558 |

Measured on 848 queries whose phrasing was not seen in training. Recall@5 is how often a right activity appears in the first five results.

The final ranking combines the model's score with weather, nearby places and other users' choices. The fine-tuned weights are not published yet, so `model:download` falls back to the base model. To build the fine-tuned one yourself, see [`training/README.md`](training/README.md).

### Architecture

```mermaid
flowchart LR
    UI["React app"] -->|"HTTP and live updates"| API["Express server"]
    API --> DB[("SQLite")]
    API --> Rank["Idea ranking"]
    Rank --> Model["Embedding model<br>runs locally"]
    API --> Ext["OpenStreetMap services<br>and Open-Meteo"]
```

### Data and privacy

- The recommendation model runs on the server, so swipes are not sent to an outside AI service.
- Place search, map images and weather come from outside services (Photon, Overpass, OpenStreetMap, Open-Meteo), which receive the search text or area.
- Passwords are stored as salted scrypt hashes. Session cookies are `HttpOnly` and `SameSite=Strict`.

### Checks

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

### Limits

- Built to run on your own computer. There is no hosted version.
- Notifications appear only inside the app; there are no phone push notifications.
- It needs a connection to the server and does not open offline.

### More documentation

- [Detailed guide](docs/guide.tr.md): every feature, rule and setting (in Turkish)
- [Preparing for production](docs/production-readiness.md) and [backend operations](docs/backend-operations.md)

## License

[MIT](LICENSE). Map data © OpenStreetMap contributors, venue list from Wikidata (CC0). [Activity photo credits](public/ideas/CREDITS.md).
