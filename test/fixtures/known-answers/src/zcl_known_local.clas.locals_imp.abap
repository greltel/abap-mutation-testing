CLASS lcl_tax DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS add IMPORTING net TYPE i RETURNING VALUE(result) TYPE i.
ENDCLASS.


CLASS lcl_tax IMPLEMENTATION.
  METHOD add.
    result = net + net / 5. " => [- killed] [* killed] [removed killed]
  ENDMETHOD.
ENDCLASS.
