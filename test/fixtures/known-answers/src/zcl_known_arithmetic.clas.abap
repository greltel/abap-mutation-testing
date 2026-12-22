"! <p class="shorttext" lang="EN">Known answers: calculations</p>
CLASS zcl_known_arithmetic DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS sum IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS difference IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS product IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS quotient IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS whole IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS rest IMPORTING a TYPE i b TYPE i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS doubled IMPORTING a TYPE i RETURNING VALUE(result) TYPE i.
ENDCLASS.


CLASS zcl_known_arithmetic IMPLEMENTATION.
  METHOD sum.
    result = a + b. " => [- killed] [removed killed]
  ENDMETHOD.

  METHOD difference.
    " The only test subtracts 0
    result = a - b. " => [+ survived] [removed killed]
  ENDMETHOD.

  METHOD product.
    " The only test multiplies by 1
    result = a * b. " => [/ survived] [removed killed]
  ENDMETHOD.

  METHOD quotient.
    result = a / b. " => [* killed] [removed killed]
  ENDMETHOD.

  METHOD whole.
    result = a DIV b. " => [MOD killed] [removed killed]
  ENDMETHOD.

  METHOD rest.
    result = a MOD b. " => [DIV killed] [removed killed]
  ENDMETHOD.

  METHOD doubled.
    result = a. " => [removed killed]
    result += a. " => [- killed] [removed killed]
  ENDMETHOD.
ENDCLASS.
