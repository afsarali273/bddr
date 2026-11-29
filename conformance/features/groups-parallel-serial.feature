Feature: Group modes and worker caps
  A serial group never overlaps; a capped group never exceeds its worker cap; ungrouped work runs freely.

  @id:s1 @group:serialg
  Scenario: serial one
    Given a step that sleeps 120 ms
  @id:s2 @group:serialg
  Scenario: serial two
    Given a step that sleeps 120 ms
  @id:s3 @group:serialg
  Scenario: serial three
    Given a step that sleeps 120 ms
  @id:c1 @group:capped
  Scenario: capped one
    Given a step that sleeps 150 ms
  @id:c2 @group:capped
  Scenario: capped two
    Given a step that sleeps 150 ms
  @id:c3 @group:capped
  Scenario: capped three
    Given a step that sleeps 150 ms
  @id:c4 @group:capped
  Scenario: capped four
    Given a step that sleeps 150 ms
  @id:f1
  Scenario: free one
    Given a step that sleeps 150 ms
  @id:f2
  Scenario: free two
    Given a step that sleeps 150 ms
