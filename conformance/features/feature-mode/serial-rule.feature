Feature: Only one rule is serial
  @serial
  Rule: serial rule
    @id:sr1
    Scenario: one
      Given a step that sleeps 120 ms
    @id:sr2
    Scenario: two
      Given a step that sleeps 120 ms
