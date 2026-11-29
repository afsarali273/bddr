Feature: Crash
  @id:crash
  Scenario: crashes when asked
    Then the worker crashes if crash=yes
  @id:after-crash
  Scenario: unrelated
    Given it takes 20 ms
