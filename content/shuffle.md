# Gedanken-Shuffle (Cognitive Shuffle). Variablen: min (5, 10, 15, 20). Endet ohne Gong.
@rate 124
@gap 1.1
vol 0.9
> Gedanken-Shuffle. Ich nenne dir gleich einzelne Wörter.
> Stell dir zu jedem Wort kurz ein Bild vor, ganz konkret. Dann kommt das nächste.
> Die Bilder müssen nichts miteinander zu tun haben. Solange dein Kopf zusammenhanglose Bilder malt, kann er nicht planen.
hold 2
words 8 30: Apfel, Leuchtturm, Gießkanne, Fahrrad, Teppich, Wolke, Kieselstein, Kerze, Holzbrücke, Schneeball, Regenschirm, Segelboot, Bergsee, Teekanne, Strohhut, Laterne, Feder, Sandburg, Bücherregal, Zitronenbaum, Wollsocke, Windmühle, Murmel, Gartenbank, Papierflieger, Eichhörnchen, Muschel, Heuballen, Briefkasten, Schaukel
vol 0.8
words 10 {0 if min==5 else 30 if min==10 else 40}: Tannenzapfen, Kompass, Strandkorb, Kirschbaum, Wasserfall, Ruderboot, Kachelofen, Sonnenblume, Pfütze, Holzlöffel, Bergwiese, Vogelnest, Seerose, Fensterladen, Marmeladenglas, Schneeschuh, Kürbis, Hängematte, Kiefernwald, Brotkorb, Glühwürmchen, Steinmauer, Wäscheleine, Pusteblume, Holzleiter, Schafherde, Moos, Tonkrug, Papierdrachen, Fischerboot, Honigglas, Dachfenster, Schneeflocke, Walnuss, Bachlauf, Gartentor, Wollknäuel, Kastanie, Leinentuch, Heißluftballon
vol 0.7
words 12 {0 if min<15 else 18 if min==15 else 40}: Düne, Nebel, Trauerweide, Kopfkissen, Almhütte, Mondsichel, Bootssteg, Lavendelfeld, Daunendecke, Flussufer, Sternenhimmel, Schafwolle, Kaminfeuer, Waldweg, Seeufer, Schneedecke, Abendrot, Holzboot, Bergkamm, Wiese, Regentropfen, Strandhafer, Lichtung, Federkissen, Ebbe, Hochnebel, Windlicht, Teich, Moosbett, Kornfeld, Wolldecke, Bucht, Abendwind, Morgentau, Heuboden, Berggipfel, Seenebel, Birkenwald, Sandbank, Nachthimmel
hold 20
