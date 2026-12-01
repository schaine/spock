# A Break is labelled by the effect its maker measured when there is one, otherwise by the step at its date

Each Break is labelled **major** or **minor**, so a Visitor is warned when a jump at the date of a change of method could be taken for a real change. When the body that makes the Series (such as BLS, behind FRED) measures the effect of the change itself, the label compares that effect with the Series' usual move (the median move from one period to the next): major when the effect is at least twice the usual move. Otherwise, the label compares the step in the Series at the Break's date with the usual move, by the same threshold. A Break whose reason is not given is always minor.

We chose this because the step at a date mixes the change of method with the economy. In January 2009, the number of unemployed people rose by 772,000 while BLS measured the effect of its population update at −42,000. Labelling that Break by the step called it major and told Visitors to distrust a jump that was real.

Approved by the Owner, `schaine`, on 2026-12-01 (ticket #69).

## Considered options

- Always label by the step at the date (the rule of tickets #24, #65 and #67). Kept where no measured effect exists, rejected where one does.

## Consequences

- Today only the number of unemployed people (`UNEMPLOY`) has measured effects: BLS gives one for each January population update. Its Breaks from 2005 on are labelled by them, and its January 2012 Break, entered as major by ticket #65, becomes minor (BLS: 42,000 more unemployed people, against a usual move of 119,500).
- `UNEMPLOY`'s Breaks before 2005 (1994 to 2004, ticket #65) keep their labels: ticket #69 did not look for BLS's measured effects on them.
