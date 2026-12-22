"! <p class="shorttext" lang="EN">Known answers: local classes</p>
CLASS zcl_known_local DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS gross IMPORTING net TYPE i RETURNING VALUE(result) TYPE i.
ENDCLASS.


CLASS zcl_known_local IMPLEMENTATION.
  METHOD gross.
    result = lcl_tax=>add( net ). " => [removed killed]
  ENDMETHOD.
ENDCLASS.
