# Zyklisches Seufzen. Variablen: min (1, 3, 5)
@rate 140
[min==1] > Zyklisches Seufzen. Sechs Atemzüge.
[min>1] > Zyklisches Seufzen. {min} Minuten.
> Zweimal durch die Nase ein, dann lang durch den Mund aus.
hold 0.6
@gap 0.1
breath on seufzen
> Ein.
at 2
> Nochmal.
at 3
> Und lang aus.
sync
> Ein.
at 2
> Nochmal.
at 3
> Lang aus.
@gap 0.8
[min==1] cycles 4
[min>1] cycles 3
[min>1] > Der zweite Atemzug füllt die Lunge ganz. Beim langen Ausatmen wird der Herzschlag langsamer.
[min==3] cycles 2
[min>=5] cycles {min*6-19}
[min>1] > Lass die Ausatmung so lang werden, wie es angenehm ist. Kein Pressen.
[min>1] cycles 3
[min>=5] > Wenn Gedanken kommen, ist das in Ordnung. Zurück zur langen Ausatmung.
[min>=5] cycles 2
[min>1] > Noch drei Atemzüge.
[min>1] cycles 3
breath off
> Gut. Atme normal weiter.
bell
