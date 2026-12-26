import { ENTETES, page, onglets, refus } from "../_lib/page-admin.js";

export async function onRequest(contexte) {
  const { request } = contexte;
  const non = await refus(contexte);
  if (non) return non;
  const contenu = `
  ${onglets("/administration/questions")}
  <div class="tete">
    <h1>Questions à la famille</h1>
    <p class="resume">La famille ne voit une question qu’après votre accord. Les réponses ne sont lues que par vous, et rien ne change sur le site sans vous.</p>
  </div>
  <div class="indicateurs-admin" id="indicateurs-questions" role="group" aria-label="Quelles questions ?"></div>
  <p id="message-questions" class="avis" role="status" aria-atomic="true">Chargement…</p>
  <div id="liste-questions"></div>
  <section aria-labelledby="titre-nouvelle-question">
    <h2 id="titre-nouvelle-question">Écrire une question</h2>
    <div class="fiche-admin" id="nouvelle-question"></div>
  </section>`;
  const scripts = `
<script src="/assets/js/site.js"></script>
<script src="/prive/arbre.js"></script>
<script src="/prive/photos.js"></script>
<script src="/assets/js/administration-questions.js"></script>`;
  return new Response(request.method === "HEAD" ? null : page("Questions à la famille", contenu, scripts), { headers: ENTETES });
}
