# Resonanzatmung 4 s ein / 6 s aus. Variablen: min (3, 5, 10, 15)
@rate 138
> Resonanzatmung. {min} Minuten.
> Vier Sekunden ein, sechs Sekunden aus. Durch die Nase, weich und ohne Druck.
> Folge dem Ton. Steigt er, atmest du ein. Fällt er, atmest du aus.
hold 0.5
@gap 0.1
breath on resonanz
> Ein.
at 4
> Und aus.
sync
> Ein.
at 4
> Aus.
@gap 0.8
cycles 3
> Der Bauch hebt sich beim Einatmen und senkt sich beim Ausatmen.
cycles {min*6-13 if min<=3 else (min*6-17)//2}
[min>=5] > Die lange Ausatmung aktiviert den Teil deines Nervensystems, der dich herunterfährt.
[min>=5] cycles {(min*6-17) - (min*6-17)//2}
[min>=5] > Wenn du abschweifst, komm einfach zum Ton zurück.
[min>=5] cycles 2
> Noch drei Atemzüge.
cycles 3
breath off
> Atme jetzt wieder in deinem eigenen Rhythmus.
bell
