"! <p class="shorttext" lang="EN">Known answers: comparisons</p>
CLASS zcl_known_comparison DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS is_large IMPORTING amount TYPE i RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS is_small IMPORTING amount TYPE i RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS is_equal IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS has_no_test IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.


CLASS zcl_known_comparison IMPLEMENTATION.
  METHOD is_large.
    " The limit itself has no test
    result = xsdbool( amount > 10 ). " => [>= survived] [<= killed] [removed killed]
  ENDMETHOD.

  METHOD is_small.
    " The limit itself has a test
    result = xsdbool( amount LT 10 ). " => [LE killed] [GE killed] [removed killed]
  ENDMETHOD.

  METHOD is_equal.
    result = xsdbool( a = b ). " => [<> killed] [removed killed]
  ENDMETHOD.

  METHOD has_no_test.
    result = xsdbool( a <> b ). " => [= survived] [removed survived]
  ENDMETHOD.
ENDCLASS.
