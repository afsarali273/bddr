Feature: Flaky
  @retry:1
  Scenario: Passes only on the second attempt
    Then the first attempt of this scenario fails
