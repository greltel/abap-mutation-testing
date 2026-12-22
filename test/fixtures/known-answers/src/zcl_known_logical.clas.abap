"! <p class="shorttext" lang="EN">Known answers: AND and OR</p>
CLASS zcl_known_logical DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS both IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS either IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS is_between IMPORTING a TYPE i RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.


CLASS zcl_known_logical IMPLEMENTATION.
  METHOD both.
    " No test has only one of the two conditions
    result = xsdbool( a = 1 AND b = 1 ). " => [<> killed] [<> killed] [OR survived] [removed killed]
  ENDMETHOD.

  METHOD either.
    result = xsdbool( a = 1 OR b = 1 ). " => [<> killed] [<> killed] [AND killed] [removed killed]
  ENDMETHOD.

  METHOD is_between.
    " This AND belongs to BETWEEN
    result = xsdbool( a BETWEEN 1 AND 2 ). " => [removed killed]
  ENDMETHOD.
ENDCLASS.
