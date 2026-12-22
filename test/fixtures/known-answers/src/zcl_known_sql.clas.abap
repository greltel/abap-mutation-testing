"! <p class="shorttext" lang="EN">Known answers: ABAP SQL</p>
CLASS zcl_known_sql DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES ids TYPE STANDARD TABLE OF zknown_item-id WITH EMPTY KEY.

    CLASS-METHODS active_from IMPORTING minimum TYPE i RETURNING VALUE(result) TYPE ids.
    CLASS-METHODS remove IMPORTING id TYPE i.
ENDCLASS.


CLASS zcl_known_sql IMPLEMENTATION.
  METHOD active_from.
    " No item has exactly the minimum of the test
    SELECT id FROM zknown_item
      WHERE amount >= @minimum " => [> survived] [< killed]
        AND active  = @abap_true " => [<> killed] [OR killed]
      ORDER BY id
      INTO TABLE @result.
  ENDMETHOD.

  METHOD remove.
    DELETE FROM zknown_item WHERE id = @id. " => [<> killed] [removed killed]
  ENDMETHOD.
ENDCLASS.
