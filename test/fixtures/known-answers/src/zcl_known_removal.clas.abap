"! <p class="shorttext" lang="EN">Known answers: removed statements</p>
CLASS zcl_known_removal DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES: BEGIN OF person,
             id   TYPE i,
             name TYPE string,
           END OF person.
    TYPES names TYPE STANDARD TABLE OF string WITH EMPTY KEY.

    METHODS sorted_names RETURNING VALUE(result) TYPE names.
    METHODS first_person RETURNING VALUE(result) TYPE person.
    METHODS first_name RETURNING VALUE(result) TYPE string.
    METHODS countdown IMPORTING start TYPE i RETURNING VALUE(result) TYPE i.

  PRIVATE SECTION.
    DATA calls TYPE i.

    METHODS count_call.
ENDCLASS.


CLASS zcl_known_removal IMPLEMENTATION.
  METHOD sorted_names.
    " Nothing tests that the call is counted
    count_call( ). " => [removed survived]
    INSERT `b` INTO TABLE result. " => [removed killed]
    APPEND `a` TO result. " => [removed killed]
    SORT result BY table_line. " => [removed killed]
  ENDMETHOD.

  METHOD first_person.
    " One statement over several lines
    result = VALUE #( id   = 1 " => [removed killed]
                      name = `Ada` ).
  ENDMETHOD.

  METHOD first_name.
    " No mutant for the declaration, and none for RETURN
    DATA(person) = first_person( ).
    IF person-id = 1. " => [<> killed]
      result = person-name. " => [removed killed]
      RETURN.
    ENDIF.
    CLEAR result. " => [removed survived]
  ENDMETHOD.

  METHOD countdown.
    DATA(rest) = start.
    WHILE rest > 0. " => [>= killed] [<= killed]
      rest = rest - 1. " => [+ timeout] [removed timeout]
      result = result + 1. " => [- killed] [removed killed]
    ENDWHILE.
  ENDMETHOD.

  METHOD count_call.
    calls = calls + 1. " => [- survived] [removed survived]
  ENDMETHOD.
ENDCLASS.
