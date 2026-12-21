# RAL·LIURE · Historial de versions

Numeració com als jocs en desenvolupament: **0.MENOR.PEDAÇ**.
El 0 vol dir que encara no és la versió final (la 1.0). El número del mig puja amb cada bloc de novetats; l'últim, amb correccions.

## v0.9.2
- El terreny s'adapta a la carretera: ja no sembla que floti ni hi ha murs de roca solts als vessants.
- La carretera no acaba tallada: continua i s'esvaeix més enllà de la sortida i de la meta, marcades amb una línia de quadres.
- Les esglésies i els castells no trepitgen la carretera, seuen sobre terreny pla i tapen el que tenen darrere.
- La càmera puja sola si hi ha un vessant entremig.
- Horitzó sense franges i revolts tancats sense línies creuades.

## v0.9.1
- Les carreteres es tapen bé entre elles: a les paelles, el tram de davant sempre queda per sobre del de darrere (abans la línia i l'asfalt de darrere es transparentaven).
- Pistes d'enduro i 4×4 més estretes i corbes més suaus: la pista ja no es doblega sobre ella mateixa als revolts tancats.
- Fora el «fum» gris (ombres d'arbres contra el cel), els trossos de tanca solts a l'interior de les paelles i les dents de serra a l'ombra dels barrancs.
- L'Ordal i Coll de Lilla: trets un tros de carrer a la sortida i una volta falsa a dalt del coll.
- La Figuera: el gir tancat de l'encreuament ara és rodó i ja no té una tanca que talla la carretera.

## v0.9.0
- Motos en 3D amb pilot, de disseny propi: una esportiva i una d'enduro. S'inclinen als revolts.
- Garatge: a la portada només hi ha tres botons, el Garatge i els dos cotxes que més has fet servir últimament. A dins hi ha tots els vehicles, en 3D, i s'hi trien.
- El relleu tapa el que queda al darrere: ja no es veuen carreteres ni arbres a través d'una muntanya, i els talussos de roca no pugen més que el terreny.
- La carretera es veu sencera també darrere del vehicle i a l'altra banda de les paelles.
- Qualitat estable: la resolució i els detalls ja no canvien mentre condueixes ni en posar pausa.
- Arbres: els matolls ja no tenen el tronc per sobre, no n'hi ha cap a l'asfalt, el bosc és més clar, els llunyans es difuminen amb l'aire en lloc de fer-se transparents i cap no tapa els pròxims revolts.

## v0.8.0
- Maquetes 3D noves dels llocs singulars, dibuixades a la GPU amb el relleu: el terreny les amaga quan queden darrere d'un turó i els arbres de darrere ja no hi passen per sobre.
- Forma i orientació reals de cada edifici, de la planta d'OpenStreetMap (116 dels 310 llocs). Esglésies amb nau, absis a l'est, campanar amb finestres geminades i teulada de teula àrab (de pissarra per sobre dels 1.000 m). Ermites amb espadanya. Castells amb muralla que segueix el contorn real, torres, merlets i torre de l'homenatge; les ruïnes, amb murs trencats. També refugis, vèrtexs geodèsics als cims i miradors.
- Paret de pedra i teules amb textura, i la mateixa llum i boira que el terreny.
- L'etiqueta d'un lloc només surt quan la maqueta es veu des de la càmera, i no tapa els botons.
- Barrancs: ombra cap al buit en lloc de la franja vermella, pedres a la vora i sense arbres als primers metres, perquè es vegi la caiguda.

## v0.7.1
- Llocs singulars (esglésies, castells…) amagats del 3D i del mapa fins que les maquetes estiguin ben acabades. Els avisos de barrancs es mantenen.

## v0.7.0
- Cada tram té els seus llocs únics, trets d'OpenStreetMap: esglésies, ermites, santuaris, castells, refugis, cims, colls i miradors. Surten al 3D al seu lloc real, amb maqueta i nom, i també a la vista general.
- Barrancs: amb el relleu LiDAR de 5 m de l'IGN es detecten les caigudes fortes al costat de la carretera (≥ 12 m; perill alt ≥ 30 m). Es marquen al 3D amb vorada vermella i blanca, al perfil i a la vista general. A dalt surt un avís («Barranc a la dreta · 48 m») i amb GPS el mòbil vibra als de perill alt. Els ponts no compten.
- Cada tram comença amb els gràfics al màxim i a la freqüència de la pantalla (fins a 120 Hz). El mode bateria ja no s'activa sol: només si l'usuari el tria.

## v0.6.0
- Relleu 3D a la targeta de tots els tramos nous, com els originals.
- Terreny 3D: roca nua als pendents forts, neu als cims segons l'època de l'any i vores suavitzades (antialiàsing).

## v0.5.0
- 38 tramos nous per tot Catalunya: 13 de cotxe, 6 de ral·li (trams històrics del Ral·li Catalunya 1996 i del Rally Costa Brava), 4 de moto, 5 d'enduro i 10 de 4×4.
- Nou: Òrrius – El Corredor.
- Traçats d'OpenStreetMap revisats: carretera esperada, sense salts ni punxes, i a les pistes cap tram amb accés de motor prohibit.
- Amplada de la carretera segons el tipus de via (principal, comarcal, local, pista).
- L'avís d'instal·lació torna a sortir a cada visita mentre l'app no estigui instal·lada.

## v0.4.0
- Relleu 3D de 14 m al voltant de cada tram, i relleu 3D a qualsevol punt de Catalunya.
- Pantalles de 60/90/120 Hz amb resolució adaptativa.
- Mode bateria baixa (30 fps, gràfics lleugers; automàtic per sota del 20 %).
- Cotxes amb reflexos de cel i sol a la carretera.
- Interfície més neta.

## v0.3.2
- Botó «Instal·la»: instal·lació directa a Android; fletxa cap al botó de Safari a l'iPhone.

## v0.3.1
- Botó de compartir a la pantalla d'inici; les actualitzacions arriben a la primera.

## v0.3.0
- Enllaç directe a cada tram, botó Compartir, exportar GPX.
- GPX importats desats al navegador.
- App instal·lable i mode sense cobertura.
- Publicada a GitHub Pages amb GPS.

## v0.1 – v0.2 (V1–V27)
- Versions anteriors fetes amb ChatGPT.
