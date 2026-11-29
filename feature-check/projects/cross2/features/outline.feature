Feature: Outline
  @retry:1
  Scenario Outline: row <n>
    Then it fails on the first attempt only when <n> is even
    Examples:
      | n |
      | 1 |
      | 2 |
      | 3 |
      | 4 |
