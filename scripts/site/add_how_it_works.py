# One-time edit that added "How Viskoé works", the draft community rules and
# English/French to site/index.html (the viskoe.com waitlist page).
import math, sys
p = sys.argv[1]; s = open(p).read()
def edit(old, new):
    global s
    assert s.count(old) == 1, old[:60]
    s = s.replace(old, new)

edit("<title>Viskoe — coming soon</title>", "<title>Viskoé — coming soon</title>")
edit('content="Viskoe is a new social network', 'content="Viskoé is a new social network')
edit('aria-label="Viskoe home"', 'aria-label="Viskoé home"')
edit("    viskoe\n  </a>", "    viskoé\n  </a>")
edit('aria-label="Viskoe logo:', 'aria-label="Viskoé logo:')
edit('<div class="word" aria-label="viskoe">', '<div class="word" aria-label="viskoé">')
edit("<span>© 2026 Viskoe</span>", "<span>© 2026 Viskoé</span>")
edit("_subject: 'New Viskoe waitlist signup'", "_subject: 'New Viskoé waitlist signup'")

css = r'''
[data-l]{display:none}
html[lang=en] [data-l=en],html[lang=fr] [data-l=fr]{display:revert}
.top{display:flex;align-items:center;gap:10px}
button.lang{flex:0 0 auto;height:34px;padding:0 12px;font-size:14px;font-weight:500;color:var(--ink);background:transparent;border:1px solid var(--line);border-radius:999px}
button.lang:hover{filter:none;background:var(--field)}
.sec{margin:88px 0 0;text-align:left}
.sec>h2{margin:0;text-align:center;font-weight:600;font-size:clamp(28px,4.2vw,38px);letter-spacing:-.02em;line-height:1.1;text-wrap:balance}
.sec>.sub{margin:12px auto 0;max-width:56ch;text-align:center;color:var(--soft)}
.cards{margin:32px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.cards li{padding:22px;border:1px solid var(--line);border-radius:18px}
.cards h3{margin:0 0 6px;font-size:19px;font-weight:600}
.cards h3 small{font-weight:400;font-size:14px;color:var(--soft);margin-left:6px}
.cards p{margin:0;font-size:15px;color:var(--soft)}
.shapes{margin:28px 0 0;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:stretch}
.stage{position:relative;border:1px solid var(--line);border-radius:18px;background:var(--field);min-height:320px;overflow:hidden;cursor:pointer}
.stage .ol{position:absolute;left:50%;top:22px;width:230px;height:230px;margin-left:-115px;color:var(--violet);transition:opacity .6s ease}
.stage .seat{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid var(--violet);background:var(--bg);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px;color:var(--violet);opacity:.35;transition:left 1s cubic-bezier(.65,0,.35,1),top 1s cubic-bezier(.65,0,.35,1),opacity .4s ease,background .4s ease,color .4s ease}
.stage .seat.lit{opacity:1;background:var(--violet);color:#fff}
.stage .wm{position:absolute;left:0;right:0;top:78px;text-align:center;font-weight:600;font-size:44px;letter-spacing:-.04em;opacity:0;transform:translateY(-10px);transition:opacity .6s ease,transform .6s ease}
.stage .bar{position:absolute;left:50%;top:190px;height:3px;width:0;border-radius:2px;background:var(--violet);transform:translateX(-50%);transition:width .5s ease-out}
.stage.done .ol{opacity:0}.stage.done .wm{opacity:1;transform:none}.stage.done .bar{width:212px}
.stage .cap{position:absolute;left:12px;right:12px;bottom:10px;margin:0;text-align:center;font-size:14px;color:var(--soft)}
.tiers{margin:0;padding:0;list-style:none;display:grid;gap:12px}
.tiers li{display:flex;gap:14px;align-items:center;padding:16px 18px;border:1px solid var(--line);border-radius:18px;color:var(--violet)}
.tiers svg{flex:0 0 44px;width:44px;height:44px}
.tiers b{display:block;font-size:17px;color:var(--ink)}
.tiers div>span{font-size:14px;color:var(--soft)}
.pill{display:inline-block;margin-left:6px;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;vertical-align:2px;background:light-dark(#EDE9FE,#2C2650);color:var(--violet)}
.draft{display:inline-block;margin:0 0 14px;padding:5px 12px;border-radius:999px;font-size:13px;font-weight:600;border:1px dashed var(--violet);color:var(--violet)}
.rules{margin:32px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.rules li{padding:20px;border:1px solid var(--line);border-radius:18px}
.rules h3{margin:0 0 6px;font-size:17px;font-weight:600}
.rules p{margin:0;font-size:15px;color:var(--soft)}
.rules li.ok{border-color:light-dark(#C7E8D3,#1F4A33)}
.rules li.wide{grid-column:1/-1}
.fine{margin:40px auto 0;max-width:60ch;text-align:center;font-size:14px;color:var(--soft)}
@media (max-width:640px){.cards,.rules,.shapes{grid-template-columns:minmax(0,1fr)}.rules li.wide{grid-column:auto}}
@media (prefers-reduced-motion:reduce){.stage *{transition:none!important}}
</style>'''
edit("gap:8px;font-size:14px;color:var(--soft)}\n</style>", "gap:8px;font-size:14px;color:var(--soft)}" + css)

edit('  <span class="soon">Coming soon</span>\n',
     '  <div class="top">\n    <span class="soon"><span data-l="en">Invite-only beta</span><span data-l="fr">Bêta sur invitation</span></span>\n    <button class="lang" id="lang" type="button" aria-label="Français / English">FR</button>\n  </div>\n')

def B(en, fr): return f'<span data-l="en">{en}</span><span data-l="fr">{fr}</span>'

edit("  <h1>Say what you mean. No shouting required.</h1>",
     "  <h1>" + B("Say what you mean. No shouting required.", "Dites l’essentiel. Sans crier.") + "</h1>")
edit("""  <p class="lede">Viskoe is a new social network for short posts and real conversations. Join the waitlist and we'll send you an early invite when the doors open.</p>""",
     '  <p class="lede">' + B("Viskoé is a new social network for short posts and real conversations. Join the waitlist and we'll send you an early invite when the doors open.",
                              "Viskoé est un nouveau réseau social pour des messages courts et de vraies conversations. Inscrivez-vous sur la liste d’attente et nous vous enverrons une invitation dès l’ouverture.") + "</p>")
edit('<button id="go" type="submit">Join the waitlist</button>', '<button id="go" type="submit">' + B("Join the waitlist", "Rejoindre la liste") + "</button>")
for en_h, fr_h, en_p, fr_p in [
    ("Short posts", "Messages courts", "Quick thoughts, replies and reposts, the way social used to feel.", "Des pensées rapides, des réponses et des partages, comme les réseaux sociaux d’avant."),
    ("An open network", "Un réseau ouvert", "Built on the AT Protocol, so your account and followers aren't locked in.", "Construit sur le protocole AT : votre compte et vos abonnés ne sont pas enfermés."),
    ("Invite-only beta", "Bêta sur invitation", "We're starting small. Waitlist members get the first invites.", "Nous commençons petit. Les inscrits sur la liste reçoivent les premières invitations."),
]:
    edit(f"      <h2>{en_h}</h2>\n      <p>{en_p}</p>", f"      <h2>{B(en_h, fr_h)}</h2>\n      <p>{B(en_p, fr_p)}</p>")

def poly(n, label, sw=2):
    pts = ' '.join(f"{22+19*math.cos(-math.pi/2+i*2*math.pi/n):.1f},{22+19*math.sin(-math.pi/2+i*2*math.pi/n):.1f}" for i in range(n))
    return f'<svg viewBox="0 0 44 44" aria-hidden="true"><polygon points="{pts}" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linejoin="round"/><text x="22" y="26.5" text-anchor="middle" font-size="12" font-weight="600" fill="currentColor">{label}</text></svg>'

RULES = [
 ("wide", "The same rules for everyone", "Les mêmes règles pour tous",
  "Officials, businesses, public figures and everyday users are held to the same rules, in public Visks and in Whispers.",
  "Responsables publics, entreprises, personnalités et utilisateurs suivent les mêmes règles, dans les Visks publics comme dans les Whispers."),
 ("", "No threats, harassment or violence", "Ni menaces, ni harcèlement, ni violence",
  "Do not threaten or harass anyone, call for violence, or celebrate violence against real people.",
  "Ne menacez et ne harcelez personne. N’appelez pas à la violence et ne vous réjouissez pas de violences contre de vraies personnes."),
 ("", "No terrorist groups", "Pas de groupes terroristes",
  "Groups listed for terrorism by the UN Security Council or the US government are banned. So is recruiting, fundraising or spreading propaganda for them.",
  "Les groupes inscrits pour terrorisme par le Conseil de sécurité de l’ONU ou le gouvernement américain sont interdits. Il est aussi interdit de recruter, de collecter des fonds ou de diffuser de la propagande pour eux."),
 ("", "No hate groups or hateful attacks", "Ni groupes haineux, ni attaques haineuses",
  "Do not attack or dehumanize people for their race, ethnicity, national origin, religion, sex, gender identity, sexual orientation, disability or serious illness. Groups that promote such hatred are banned.",
  "N’attaquez et ne déshumanisez personne en raison de sa race, son ethnie, son origine nationale, sa religion, son sexe, son identité de genre, son orientation sexuelle, son handicap ou une maladie grave. Les groupes qui propagent cette haine sont interdits."),
 ("", "No armed groups that target civilians", "Pas de groupes armés qui visent des civils",
  "No one may recruit fighters, fund weapons or organize violence here. Opposing a government or calling for peaceful change is allowed.",
  "Personne ne peut recruter des combattants, financer des armes ou organiser des violences ici. S’opposer à un gouvernement ou appeler à un changement pacifique est permis."),
 ("", "No Holocaust denial or praise of Hitler", "Ni négation de la Shoah, ni éloge d’Hitler",
  "We remove posts that deny or minimize the Holocaust, or that praise or justify Hitler, the Nazis or their crimes.",
  "Nous retirons les messages qui nient ou minimisent la Shoah, ou qui font l’éloge d’Hitler, des nazis ou de leurs crimes, ou les justifient."),
 ("", "No false claims that cause real harm", "Pas de fausses informations dangereuses",
  "We act when a claim is provably false and could cause real harm, such as a wrong voting date. Opinions, satire and honest disputes are fine.",
  "Nous agissons quand une affirmation est prouvée fausse et peut causer un réel préjudice, comme une fausse date de vote. Les opinions, la satire et les vrais débats sont permis."),
 ("ok", "Always welcome", "Toujours les bienvenus",
  "News, teaching, history, satire, criticism of any government or idea, and posts that condemn hate.",
  "L’actualité, l’enseignement, l’histoire, la satire, la critique de tout gouvernement ou de toute idée, et les messages qui condamnent la haine."),
 ("wide", "If a rule is broken", "En cas d’infraction",
  "We label or remove the post, warn or suspend the account, or close it. Banned groups are closed at once. We also hide posts from other services, such as Bluesky, that break these rules. You can report posts in the app and appeal our decisions.",
  "Nous étiquetons ou retirons le message, avertissons ou suspendons le compte, ou le fermons. Les comptes des groupes interdits sont fermés aussitôt. Nous masquons aussi les messages d’autres services, comme Bluesky, qui enfreignent ces règles. Vous pouvez signaler un message dans l’application et contester nos décisions."),
]
rules_html = "\n".join(
    '      <li' + (' class="%s"' % c if c else '') + f'><h3>{B(he, hf)}</h3><p>{B(pe, pf)}</p></li>' for c, he, hf, pe, pf in RULES)

sections = f'''
  <section class="sec" id="how" aria-labelledby="how-h">
    <h2 id="how-h">{B("How Viskoé works", "Comment fonctionne Viskoé")}</h2>
    <p class="sub">{B("A few simple words, and you choose who hears you.", "Quelques mots simples, et vous choisissez qui vous entend.")}</p>
    <ul class="cards">
      <li><h3>Visk</h3><p>{B("A post on Viskoé, up to 140 characters. Say what you mean.", "Un message sur Viskoé, jusqu’à 140 caractères. Dites l’essentiel.")}</p></li>
      <li><h3>Viskers</h3><p>{B("The people who follow you. Only your Viskers can be in your groups.", "Les personnes qui vous suivent. Seuls vos Viskers peuvent faire partie de vos groupes.")}</p></li>
      <li><h3>Tutti <small data-l="en">everyone</small><small data-l="fr">tout le monde</small></h3><p>{B("A Visk for everyone. This is the default.", "Un Visk pour tout le monde. C’est le choix par défaut.")}</p></li>
      <li><h3>Whisper <small data-l="en">your group</small><small data-l="fr">votre groupe</small></h3><p>{B("A Visk for a small group of your Viskers only, stored encrypted. Members can reply inside it.", "Un Visk pour un petit groupe de vos Viskers seulement, stocké chiffré. Les membres peuvent y répondre.")}</p></li>
    </ul>
    <div class="shapes">
      <div class="stage" id="stage" role="img" aria-label="A Losange with four seats. Each seat lights up when that person opens the Whisper. When all four have opened it, the shape unfolds into a line under the viskoé name.">
        <svg class="ol" viewBox="0 0 230 230" aria-hidden="true"><polygon points="115,10 220,115 115,220 10,115" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="2" stroke-dasharray="7 6"/></svg>
        <div class="wm" aria-hidden="true">viskoé</div>
        <div class="bar" aria-hidden="true"></div>
        <div class="seat" aria-hidden="true">1</div><div class="seat" aria-hidden="true">2</div><div class="seat" aria-hidden="true">3</div><div class="seat" aria-hidden="true">4</div>
        <p class="cap">{B("Seats light up as each person opens your Whisper. Tap to replay.", "Les places s’allument quand chacun ouvre votre Whisper. Touchez pour revoir.")}</p>
      </div>
      <ul class="tiers">
        <li>{poly(4, "4", 2.5)}<div><b>Losange <span class="pill">{B("Free", "Gratuit")}</span></b><span>{B("Up to 4 Viskers. Live now.", "Jusqu’à 4 Viskers. Disponible.")}</span></div></li>
        <li>{poly(10, "10")}<div><b>{B("Decagon", "Décagone")}</b><span>{B("Up to 10 Viskers. Coming for businesses.", "Jusqu’à 10 Viskers. Bientôt pour les entreprises.")}</span></div></li>
        <li>{poly(30, "30")}<div><b>{B("Triacontagon", "Triacontagone")}</b><span>{B("Up to 30 Viskers. Coming for businesses.", "Jusqu’à 30 Viskers. Bientôt pour les entreprises.")}</span></div></li>
      </ul>
    </div>
  </section>

  <section class="sec" id="rules" aria-labelledby="rules-h">
    <div style="text-align:center"><span class="draft">{B("Draft, not yet in force", "Projet, pas encore en vigueur")}</span></div>
    <h2 id="rules-h">{B("Free speech brings us together. Rules keep us together.", "La liberté d’expression nous rassemble. Les règles nous gardent unis.")}</h2>
    <p class="sub">{B("Viskoé’s community rules protect open conversation, so everyone can take part.", "Les règles de la communauté Viskoé protègent le dialogue, pour que chacun puisse y participer.")}</p>
    <ul class="rules">
{rules_html}
    </ul>
    <p class="fine">{B("Viskoé is in invite-only beta, for adults 18 and over.", "Viskoé est en bêta sur invitation, réservée aux 18 ans et plus.")}</p>
  </section>
</main>'''
edit("\n</main>", sections)

edit("  const say = (text, kind) =>", "  const fr = () => document.documentElement.lang === 'fr';\n  const T = (en, f) => (fr() ? f : en);\n  const say = (text, kind) =>")
for en, f in [
    ("Please enter a valid email address.", "Veuillez saisir une adresse e-mail valide."),
    ("Preview only: signups aren’t connected yet, so this address wasn’t saved.", "Aperçu seulement : cette adresse n’a pas été enregistrée."),
    ("You’re on the list. We’ll email you when your invite is ready.", "Vous êtes sur la liste. Nous vous écrirons quand votre invitation sera prête."),
    ("Something went wrong. Please try again in a moment.", "Un problème est survenu. Réessayez dans un instant."),
]:
    edit(f"say('{en}'", f"say(T('{en}', '{f}')")
edit("say('Joining…')", "say(T('Joining…', 'Inscription…'))")

edit("</script>\n</body>", '''</script>
<script>
{
  // Language: French for French-speaking browsers, switchable, remembered.
  const root = document.documentElement;
  const btn = document.getElementById('lang');
  const email = document.getElementById('email');
  let saved = null;
  try { saved = localStorage.getItem('viskoe-lang'); } catch (e) {}
  const set = (l) => {
    root.lang = l;
    btn.textContent = l === 'fr' ? 'EN' : 'FR';
    email.placeholder = l === 'fr' ? 'vous@exemple.com' : 'you@example.com';
    document.title = l === 'fr' ? 'Viskoé — bientôt disponible' : 'Viskoé — coming soon';
  };
  set(saved || ((navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en'));
  btn.addEventListener('click', () => {
    const l = root.lang === 'fr' ? 'en' : 'fr';
    set(l);
    try { localStorage.setItem('viskoe-lang', l); } catch (e) {}
  });

  // Losange demo: seats fill top, right, left, bottom and light up one by
  // one as people open the Whisper; then the shape unfolds into a line.
  const stage = document.getElementById('stage');
  const seats = [...stage.querySelectorAll('.seat')];
  const ring = [[0, 32], [105, 137], [-105, 137], [0, 242]];
  const line = [-81, -27, 27, 81];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [];
  const place = (unfolded) => seats.forEach((el, i) => {
    el.style.left = `calc(50% + ${unfolded ? line[i] : ring[i][0]}px)`;
    el.style.top = `${unfolded ? 160 : ring[i][1]}px`;
  });
  const play = () => {
    timers.forEach(clearTimeout); timers = [];
    stage.classList.remove('done'); seats.forEach((el) => el.classList.remove('lit')); place(false);
    if (reduce) { seats.forEach((el) => el.classList.add('lit')); place(true); stage.classList.add('done'); return; }
    seats.forEach((el, i) => timers.push(setTimeout(() => el.classList.add('lit'), 700 + i * 650)));
    timers.push(setTimeout(() => { place(true); stage.classList.add('done'); }, 700 + 4 * 650 + 300));
  };
  place(false);
  stage.addEventListener('click', play);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries, obs) => {
      if (entries[0].isIntersecting) { play(); obs.disconnect(); }
    }, {threshold: 0.5}).observe(stage);
  } else play();
}
</script>
</body>''')
open(p, 'w').write(s)
print('ok')
