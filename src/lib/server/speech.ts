// How the LLM writes the text that the voice (Phonon, Italian only) reads:
// the model pronounces everything with Italian rules, so English words and
// symbols are spelled the way an Italian would say them.
export const SPEECH_RULES = `Il testo "speech" viene letto da una voce sintetica che conosce solo l'italiano e pronuncia ogni parola con le regole italiane. Scrivilo perché suoni giusto:
- ogni parola o espressione inglese scritta come la pronuncerebbe un italiano, con l'accento dove serve, anche se è comune nel gergo tecnico italiano: runtime → ràntaim, build → bild, benchmark → bènchmark, garbage collector → gàrbegg collèctor, parser → pàrser, deploy → diplòi, framework → fréimuork, hello world → èllo uòrld, README → ridmì, machine learning → mascìn lèrning, open source → òpen sors, software → sòftuer, browser → bràuser. Restano come sono solo le parole che un italiano legge già giuste (film, sport, bar, web, computer);
- nomi propri inglesi allo stesso modo (GitHub → ghìtab, Kubernetes → kubernètis), quelli italiani o già leggibili restano come sono;
- numeri di versione e decimali con la parola "punto": 1.0 → uno punto zero, Python 3.12 → pàiton tre punto dodici;
- sigle lette lettera per lettera all'italiana (API → a pi i, CPU → ci pi u) o per esteso se si dicono così (MB → megabyte, GB → gigabyte, km → chilometri);
- niente simboli, URL, markdown o elenchi puntati: solo frasi complete, con il punto solo a fine frase.`;
