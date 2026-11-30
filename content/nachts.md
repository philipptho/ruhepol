# Nachts wieder einschlafen. Variablen: min (5, 8, 12). Sehr leise, endet ohne Gong.
@rate 124
@gap 1.2
vol 0.8
> Du bist wach geworden. Das ist normal, und es ist nicht schlimm.
> Schau nicht auf die Uhr. Es gibt jetzt nichts zu lösen.
> Was immer dir einfällt: Es hat Zeit bis morgen.
hold 2
> Atme mit dem Ton. Lang und weich aus.
breath on resonanz 0.4
cycles {6 if min==5 else 12 if min==8 else 15}
breath off
vol 0.7
> Jetzt nenne ich dir einzelne Wörter. Stell dir zu jedem kurz ein Bild vor. Mehr musst du nicht tun.
words 10 {16 if min==5 else 30}: Düne, Nebel, Trauerweide, Kopfkissen, Almhütte, Mondsichel, Bootssteg, Lavendelfeld, Daunendecke, Flussufer, Sternenhimmel, Schafwolle, Kaminfeuer, Waldweg, Seeufer, Schneedecke, Abendrot, Holzboot, Bergkamm, Wiese, Regentropfen, Strandhafer, Lichtung, Federkissen, Ebbe, Hochnebel, Windlicht, Teich, Moosbett, Kornfeld
vol 0.6
[min>=12] words 12 18: Wolldecke, Bucht, Abendwind, Morgentau, Heuboden, Berggipfel, Seenebel, Birkenwald, Sandbank, Nachthimmel, Muschel, Feder, Wolke, Bergsee, Laterne, Segelboot, Kieselstein, Kerze
hold 20
