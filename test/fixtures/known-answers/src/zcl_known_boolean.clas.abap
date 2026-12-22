"! <p class="shorttext" lang="EN">Known answers: abap_true and abap_false</p>
CLASS zcl_known_boolean DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS yes RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS no RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS number IMPORTING flag TYPE abap_bool RETURNING VALUE(result) TYPE i.
ENDCLASS.


CLASS zcl_known_boolean IMPLEMENTATION.
  METHOD yes.
    result = abap_true. " => [abap_false killed] [removed killed]
  ENDMETHOD.

  METHOD no.
    " Without the assignment the result is initial, and that is abap_false too
    result = abap_false. " => [abap_true killed] [removed survived]
  ENDMETHOD.

  METHOD number.
    " One mutant, because <> abap_true and = abap_false are the same
    IF flag = abap_true. " => [<> killed]
      result = 1. " => [removed killed]
    ELSE.
      result = 2. " => [removed killed]
    ENDIF.
  ENDMETHOD.
ENDCLASS.
