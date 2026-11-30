-- A Break whose reason Eurostat does not give is minor whatever its step, so
-- no chart shows a tick it cannot explain (the Owner, 2026-11-30, on pull
-- request #62). This turns four Breaks of 20261130220000_breaks.sql from
-- major to minor: France's income inequality in 2008, and France's
-- AI-exposed occupations in 2013 (general and keyboard clerks, customer
-- services clerks) and 2024 (ICT professionals).
update public.breaks
set importance = 'minor'
where importance = 'major'
  and explanation = 'Eurostat marks a break in the series here; its notes do not say why';
