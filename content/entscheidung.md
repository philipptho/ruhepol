# Entscheidungs-Klärung. Variablen: min (6, 9, 14)
@rate 138
@target {min*60}
> Entscheidungs-Klärung. {min} Minuten.
> Ich stelle dir Fragen und lasse dir Zeit. Du musst am Ende nicht entschieden haben. Du sollst klarer sehen.
> Zuerst ankommen. Atme mit dem Ton.
breath on resonanz
cycles {6 if min==6 else 9 if min==9 else 12}
breath off
> Erste Frage. Worum geht es genau? Formuliere die Entscheidung in einem einzigen Satz.
pause 20
> Nächste Frage. Stell dir vor, ein guter Freund steht vor genau dieser Entscheidung, mit genau deinen Fakten. Was würdest du ihm raten?
pause 35
> Schau jetzt aus der Zukunft zurück. Wie wichtig ist diese Entscheidung in zehn Tagen?
pause 10
> In zehn Monaten?
pause 10
> In zehn Jahren?
pause 14
> Nächste Frage. Angenommen, du hast die Option gewählt, zu der du gerade neigst. Ein Jahr ist vergangen, und es ist schiefgegangen. Woran hat es am wahrscheinlichsten gelegen?
pause 35
> Lässt sich dieses Risiko vorher kleiner machen?
pause 18
[min>=9] > Was weißt du noch nicht, was du mit wenig Aufwand herausfinden könntest?
[min>=9] pause 25
[min>=14] > Stell dir vor, die bisher investierte Zeit und das investierte Geld sind weg, egal wie du dich entscheidest. Was würdest du dann tun?
[min>=14] pause 30
> Letzte Frage. Was ist der kleinste nächste Schritt? Etwas, das du heute oder morgen tun kannst.
pause 22
> Halte gleich in einem Satz fest, wo du jetzt stehst. Dann ist das Thema für den Moment abgelegt.
bell
