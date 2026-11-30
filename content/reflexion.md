# Tagesreflexion. Variablen: min (3, 5, 8)
@rate 138
@target {min*60}
> Tagesreflexion. {min} Minuten.
> Wir schauen konkret auf heute. Kein Urteil über dich, nur ein Blick auf den Tag.
breath on resonanz
cycles {2 if min==3 else 3}
breath off
> Geh den Tag kurz durch, vom Aufstehen bis jetzt. Wie ein Film im Schnelldurchlauf.
pause 20
> Was ist heute gut gelaufen? Nenn drei konkrete Dinge. Auch kleine.
pause 28
> Was ist offen geblieben? Zähl es auf, ohne es jetzt zu lösen.
pause 24
[min>=5] > Gab es einen Moment, in dem du gern anders gehandelt hättest? Was genau würdest du beim nächsten Mal tun?
[min>=5] pause 28
[min>=8] > Wofür bist du heute dankbar? Eine Person, ein Moment, eine Kleinigkeit.
[min>=8] pause 28
> Was nimmst du aus heute mit? Ein Satz.
pause 18
> Schreib das Offene gleich auf. Dann muss dein Kopf es nicht über Nacht festhalten. Der Tag ist damit abgeschlossen.
bell 0.7
