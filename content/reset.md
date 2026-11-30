# Reset zwischen Terminen. Variablen: min (1, 2, 3)
@rate 140
@target {min*60}
> Reset. Kurz raus aus dem letzten Termin.
> Was gerade war, ist vorbei. Folge dem Ton: steigt er, atmest du ein. Fällt er, atmest du aus.
breath on resonanz
cycles {2 if min==1 else 4 if min==2 else 8}
[min>=2] > Lass mit jeder Ausatmung das letzte Gespräch ein Stück los.
[min>=2] cycles {2 if min==2 else 5}
breath off
[min>=2] > Spür kurz deine Füße am Boden.
[min>=2] pause 6
> Was ist das eine, worum es als Nächstes geht?
pause 10
> Gut. Weiter.
bell 0.7
